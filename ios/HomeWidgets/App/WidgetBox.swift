import Foundation
import WidgetKit

/// The app's side of the box it shares with the widgets (HomeWidgets/Store.swift). Move this file into ios/Pockets when
/// the widget target exists; Phone.swift then answers the page's three asks with it (docs/pc-todo.md has the lines).
enum WidgetBox {
    private static let group = "group.com.pocketsbyrodar.app"
    private static var defaults: UserDefaults? { UserDefaults(suiteName: group) }

    /// ask "widgets": keeps the days the page built and has every widget drawn again.
    static func keep(_ json: String) -> Bool {
        guard let file = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)?.appendingPathComponent("widgets.json") else { return false }
        do { try Data(json.utf8).write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication]) } catch { return false }
        WidgetCenter.shared.reloadAllTimelines()
        return true
    }
    /// ask "widgetsLeft": what was touched on the widgets, as the text the page reads.
    static func left() -> String { defaults?.data(forKey: "left").flatMap { String(data: $0, encoding: .utf8) } ?? "[]" }
    /// ask "widgetsTook": the page saved these, so they go. Anything touched meanwhile stays.
    static func took(_ ids: [String]) {
        guard let data = defaults?.data(forKey: "left"), let all = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] else { return }
        defaults?.set(try? JSONSerialization.data(withJSONObject: all.filter { !ids.contains($0["id"] as? String ?? "") }), forKey: "left")
    }
}
