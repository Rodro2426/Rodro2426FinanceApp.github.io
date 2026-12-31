import AppIntents
import Foundation

/// What the app leaves written for the widgets (app/src/ui/widgetFeed.ts), in the folder both can open.
nonisolated struct Feed: Codable, Sendable {
    struct Square: Codable, Sendable {
        let name, go, photo, icon, text: String
        let back, ink: [Double]
    }
    /// A day from its midnight (in milliseconds). `squares`: what each one says, in the same order.
    struct Day: Codable, Sendable {
        let at: Double
        let word, amount: String
        let squares: [String]
        var date: Date { Date(timeIntervalSince1970: at / 1000) }
    }
    let add, today: String
    let squares: [Square]
    let days: [Day]

    private static var file: URL? {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: "group.com.pocketsbyrodar.app")?.appending(path: "widgets.json")
    }
    static func read() -> Feed? {
        guard let file, let data = try? Data(contentsOf: file) else { return nil }
        return try? JSONDecoder().decode(Feed.self, from: data)
    }
    /// True when it changed. Empty: nothing to show, so nothing is left behind.
    static func write(_ text: String) -> Bool {
        guard let file else { return false }
        if text.isEmpty { return (try? FileManager.default.removeItem(at: file)) != nil }
        let new = Data(text.utf8)
        if (try? Data(contentsOf: file)) == new { return false }
        return (try? new.write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])) != nil
    }
}

/// Where a notification or a widget asked to go. It waits here until the page is ready.
@MainActor enum Door {
    static var link: String? { didSet { if link != nil { knock() } } }
    static var knock: () -> Void = {}
}

/// A tap on a widget's button: opens the app on that screen. iOS doesn't let a widget have a keyboard.
struct OpenPockets: AppIntent {
    static let title: LocalizedStringResource = "Agregar gasto"
    static let isDiscoverable = false
    static let supportedModes: IntentModes = .foreground(.immediate)
    @Parameter(title: "go") var go: String
    init() {}
    init(_ go: String) { self.go = go }
    @MainActor func perform() async throws -> some IntentResult {
        Door.link = go
        return .result()
    }
}
