import Foundation
import WidgetKit

/// The box the app and its widgets share. The app leaves the snapshot there; the widgets leave what you touched.
enum Store {
    static let group = "group.com.pocketsbyrodar.app"
    private static var defaults: UserDefaults? { UserDefaults(suiteName: group) }
    private static var file: URL? { FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)?.appendingPathComponent("widgets.json") }

    /// Today and the days after it, or nothing if Pockets hasn't been opened yet.
    static func days() -> [Snap] {
        guard let file, let d = try? Data(contentsOf: file) else { return [] }
        return (try? JSONDecoder().decode([Snap].self, from: d)) ?? []
    }
    /// The example the widget gallery shows before there is anything of yours.
    static let sample: Snap? = Bundle.main.url(forResource: "Sample", withExtension: "json").flatMap { try? Data(contentsOf: $0) }.flatMap { try? JSONDecoder().decode(Snap.self, from: $0) }

    /// Called by the app with what the page built (Phone.swift, ask "widgets"). Only reachable with the phone unlocked once.
    static func keep(_ json: String) {
        guard let file else { return }
        try? Data(json.utf8).write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        WidgetCenter.shared.reloadAllTimelines()
    }

    // The keypad.
    static var typed: String { get { defaults?.string(forKey: "typed") ?? "" } set { defaults?.set(newValue, forKey: "typed") } }
    static var into: String? { get { defaults?.string(forKey: "into") } set { defaults?.set(newValue, forKey: "into") } }

    /// What was touched on a widget and the app hasn't picked up yet. Same shape as the Apple Pay inbox (lib/quickadd.ts).
    struct Left: Codable { var id: String; var kind: String; var amt: Double?; var pocket: String?; var ref: String?; var ts: Double }
    static func leave(_ kind: String, amt: Double? = nil, pocket: String? = nil, ref: String? = nil) {
        var all = waiting(); all.append(Left(id: UUID().uuidString, kind: kind, amt: amt, pocket: pocket, ref: ref, ts: Date().timeIntervalSince1970 * 1000))
        defaults?.set(try? JSONEncoder().encode(all), forKey: "left")
    }
    static func waiting() -> [Left] { (defaults?.data(forKey: "left")).flatMap { try? JSONDecoder().decode([Left].self, from: $0) } ?? [] }
    /// The app takes them, and says which ones it saved; only those go away.
    static func took(_ ids: [String]) { defaults?.set(try? JSONEncoder().encode(waiting().filter { !ids.contains($0.id) }), forKey: "left") }
}
