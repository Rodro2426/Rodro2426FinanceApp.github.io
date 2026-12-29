import SwiftUI

// The app is for the iPhone. The Mac lines only exist so the screens can be tried on a Mac without Xcode (ios/preview.sh).
#if os(iOS)
extension Color {
    static let page = Color(uiColor: .systemGroupedBackground)
    static let card = Color(uiColor: .secondarySystemGroupedBackground)
    /// Cobalt for buttons; lighter in dark mode, where cobalt is hard to see.
    static let accent = Color(uiColor: UIColor { UIColor(Color(hex: $0.userInterfaceStyle == .dark ? "#8ea6ff" : "#2f4fe0")) })
}
extension View {
    func amountKeyboard() -> some View { keyboardType(.decimalPad) }
}
#else
extension Color {
    static let page = Color(nsColor: NSColor(name: nil) { NSColor(Color(hex: $0.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua ? "#000000" : "#f2f2f7")) })
    static let card = Color(nsColor: .controlBackgroundColor)
    static let accent = Color(nsColor: NSColor(name: nil) { NSColor(Color(hex: $0.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua ? "#8ea6ff" : "#2f4fe0")) })
}
extension View {
    func amountKeyboard() -> some View { self }
}
#endif
