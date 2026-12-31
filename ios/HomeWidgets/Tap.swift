import SwiftUI

/// What touching a part of a widget does.
enum Go: Hashable, Sendable {
    /// Opens the app there: "add", "add:<pocket>", "pocket:<id>", or a tab (the page reads it as location.hash, App.tsx).
    case open(String)
    /// A key of the keypad: a digit, "del", or "00".
    case key(String)
    /// The pocket the keypad's amount goes to.
    case into(String)
    /// Saves what's typed.
    case save
    /// Saves one of the usual expenses, in one touch.
    case often(String)
    /// "Paid" on a bill.
    case paid(String)
    /// "I spent nothing today".
    case zero
}

/// The drawing program has no Home Screen to touch, so there this is only its content.
struct Tap<Content: View>: View {
    var go: Go, content: Content
    init(_ go: Go, @ViewBuilder _ content: () -> Content) { self.go = go; self.content = content() }
    var body: some View {
        #if DRAWING
        content
        #else
        switch go {
        case .open(let place): Link(destination: URL(string: "pocketsapp://open/\(place.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? "")")!) { content }
        case .key(let k): Button(intent: PressKey(key: k)) { content }.buttonStyle(.plain)
        case .into(let id): Button(intent: PickPocket(pocket: id)) { content }.buttonStyle(.plain)
        case .save: Button(intent: SaveTyped()) { content }.buttonStyle(.plain)
        case .often(let id): Button(intent: SaveOften(often: id)) { content }.buttonStyle(.plain)
        case .paid(let id): Button(intent: MarkPaid(bill: id)) { content }.buttonStyle(.plain)
        case .zero: Button(intent: SpentNothing()) { content }.buttonStyle(.plain)
        }
        #endif
    }
}
