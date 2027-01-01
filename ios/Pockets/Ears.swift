import AVFAudio
import NaturalLanguage
import Speech

/// Writes down the same sound twice, in Spanish and in English, and keeps the one that makes sense. All on the phone: the sound never leaves it.
final class Hearing {
    private struct Said {
        var done = "", now = "", sure = 0.0, letters = 0.0
        var text: String { (done + now).trimmingCharacters(in: .whitespacesAndNewlines) }
        var sureness: Double { letters > 0 ? sure / letters : 0 }
    }
    private let writers: [(language: String, writer: SpeechTranscriber)]
    private let analyzer: SpeechAnalyzer
    private let sound: AsyncStream<AnalyzerInput>.Continuation
    private let stream: AsyncStream<AnalyzerInput>
    private var said: [String: Said] = [:]
    private var readers: [Task<Void, Never>] = []
    /// What Apple's model wants to hear; the microphone is turned into this.
    let format: AVAudioFormat

    private static func writer(_ language: String) -> SpeechTranscriber {
        SpeechTranscriber(locale: Locale(identifier: language == "es" ? "es-US" : "en-US"), transcriptionOptions: [], reportingOptions: [.volatileResults, .fastResults], attributeOptions: [.transcriptionConfidence])
    }
    private static func has(_ language: String) async -> Bool { await AssetInventory.status(forModules: [writer(language)]) == .installed }
    /// Apple's free voice models, one per language: the iPhone downloads them once.
    static func fetch(_ languages: [String] = ["es", "en"]) async {
        guard SpeechTranscriber.isAvailable else { return }
        for l in languages where !(await has(l)) { try? await AssetInventory.assetInstallationRequest(supporting: [writer(l)])?.downloadAndInstall() }
    }

    /// Nil when this phone can't. `first`: the app's language, the one it waits for when neither is here yet.
    init?(first: String) async {
        guard SpeechTranscriber.isAvailable else { return nil }
        var here: [String] = []
        for l in ["es", "en"] where await Self.has(l) { here.append(l) }
        if here.isEmpty { await Self.fetch([first]); if await Self.has(first) { here = [first] } }
        let writers = here.map { ($0, Self.writer($0)) }
        guard !writers.isEmpty, let format = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: writers.map(\.1)) else { return nil }
        self.writers = writers; self.format = format
        analyzer = SpeechAnalyzer(modules: writers.map(\.1))
        (stream, sound) = AsyncStream.makeStream()
    }

    /// `heard` gets the words so far each time there's something new.
    func start(_ heard: @escaping (String) -> Void) async throws {
        for (language, writer) in writers {
            readers.append(Task { [weak self] in
                do {
                    for try await r in writer.results {
                        guard let self else { return }
                        var x = said[language] ?? Said(); let words = String(r.text.characters)
                        if r.isFinal {
                            x.done += words; x.now = ""
                            for run in r.text.runs { if let c = run.transcriptionConfidence { let n = Double(r.text[run.range].characters.count); x.sure += c * n; x.letters += n } }
                        } else { x.now = words }
                        said[language] = x; heard(soFar)
                    }
                } catch {}
            })
        }
        try await analyzer.start(inputSequence: stream)
    }
    /// How a piece of sound gets in, from the microphone's own thread.
    var feed: @Sendable (AnalyzerInput) -> Void { let sound = sound; return { sound.yield($0) } }

    /// While you talk: the one that reads most like its own language.
    private var soFar: String {
        said.filter { !$0.value.text.isEmpty }.max { Self.reads($0.value.text, $0.key) < Self.reads($1.value.text, $1.key) }?.value.text ?? ""
    }
    private static func reads(_ text: String, _ language: String) -> Double {
        let judge = NLLanguageRecognizer(); judge.languageConstraints = [.spanish, .english]; judge.processString(text)
        return judge.languageHypotheses(withMaximum: 2)[NLLanguage(language)] ?? 0
    }
    /// Once you're done: the one Apple is surest of, as long as it reads like its own language. The Spanish one also writes down
    /// English, sure of itself and with mistakes ("Launch with" for "Lunch with Mateo").
    func finish() async -> String {
        sound.finish()
        try? await analyzer.finalizeAndFinishThroughEndOfInput()
        for r in readers { await r.value }
        let marks = said.filter { !$0.value.text.isEmpty }.map { (text: $0.value.text, mark: $0.value.sureness * Self.reads($0.value.text, $0.key)) }
        return marks.max { $0.mark < $1.mark }?.text ?? ""
    }
    func drop() { sound.finish(); readers.forEach { $0.cancel() }; Task { await analyzer.cancelAndFinishNow() } }
}

#if os(iOS)
/// The microphone: listens, and stops by itself when you go quiet.
final class Ears {
    private let engine = AVAudioEngine()
    private var hearing: Hearing?
    private var quiet: Task<Void, Never>?
    private var tell: ((String, Double, Bool) -> Void)?
    private var text = ""
    /// Counts the times it was asked to listen or stop: what was getting ready for an older one doesn't start.
    private var turn = 0

    /// "on", "denied" (no permission) or "no" (this phone can't understand speech by itself).
    /// `tell` gets the words so far, how loud it is from 0 to 1, and whether it's over.
    func start(_ language: String, tell: @escaping (String, Double, Bool) -> Void) async -> String {
        stop()
        let mine = turn
        guard await AVAudioApplication.requestRecordPermission() else { return "denied" }
        guard let hearing = await Hearing(first: language), mine == turn else { return "no" }
        do {
            try AVAudioSession.sharedInstance().setCategory(.record, mode: .measurement, options: .duckOthers)
            try AVAudioSession.sharedInstance().setActive(true, options: .notifyOthersOnDeactivation)
            let mic = engine.inputNode.outputFormat(forBus: 0)
            guard mic.sampleRate > 0, let turner = AVAudioConverter(from: mic, to: hearing.format) else { return "no" }
            try await hearing.start { [weak self] words in
                guard let self, self.hearing === hearing, words != self.text else { return }
                self.text = words; self.tell?(words, 0.5, false); self.wait(1.6)
            }
            guard mine == turn else { hearing.drop(); return "no" }
            text = ""; self.tell = tell; self.hearing = hearing
            Self.tap(engine.inputNode, turner, into: hearing.feed) { [weak self] loud in Task { @MainActor in if let self, self.hearing != nil { self.tell?(self.text, loud, false) } } }
            engine.prepare()
            try engine.start()
        } catch { hearing.drop(); stop(); return "no" }
        wait(6)
        return "on"
    }

    /// Stops and hands over what was heard.
    func finish() {
        guard let hearing, let tell else { return }
        let said = text
        self.hearing = nil; stop()
        Task { let sure = await hearing.finish(); tell(sure.isEmpty ? said : sure, 0, true) }
    }

    func stop() {
        turn += 1
        quiet?.cancel(); quiet = nil; tell = nil
        hearing?.drop(); hearing = nil
        guard engine.isRunning else { return }
        engine.stop(); engine.inputNode.removeTap(onBus: 0)
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }

    /// Nothing new for a moment: you finished talking.
    private func wait(_ seconds: Double) {
        quiet?.cancel()
        quiet = Task { [weak self] in try? await Task.sleep(for: .seconds(seconds)); if !Task.isCancelled { self?.finish() } }
    }

    // Apple calls this back from its own thread.
    private nonisolated static func tap(_ mic: AVAudioInputNode, _ turner: AVAudioConverter, into feed: @escaping @Sendable (AnalyzerInput) -> Void, loud: @escaping @Sendable (Double) -> Void) {
        mic.installTap(onBus: 0, bufferSize: 4096, format: turner.inputFormat) { @Sendable buffer, _ in
            if let b = turned(buffer, turner) { feed(b) }
            guard let wave = buffer.floatChannelData?[0], buffer.frameLength > 0 else { return }
            let n = Int(buffer.frameLength), power = (0..<n).reduce(Float(0)) { $0 + wave[$1] * wave[$1] } / Float(n)
            loud(Double(min(1, max(0, (20 * log10(max(power.squareRoot(), 0.0001)) + 50) / 40))))
        }
    }
}
#endif

/// The same sound in another format.
nonisolated func turned(_ buffer: AVAudioPCMBuffer, _ turner: AVAudioConverter) -> AnalyzerInput? {
    let room = AVAudioFrameCount(Double(buffer.frameLength) * turner.outputFormat.sampleRate / turner.inputFormat.sampleRate) + 64
    guard let out = AVAudioPCMBuffer(pcmFormat: turner.outputFormat, frameCapacity: room) else { return nil }
    nonisolated(unsafe) let given = buffer
    nonisolated(unsafe) var used = false
    turner.convert(to: out, error: nil) { _, state in
        if used { state.pointee = .noDataNow; return nil }
        used = true; state.pointee = .haveData; return given
    }
    return out.frameLength > 0 ? AnalyzerInput(buffer: out) : nil
}
