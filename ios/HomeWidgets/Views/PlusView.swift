import SwiftUI

/// 11. Gasto nuevo. Only small: a big +, and under it what's left to spend today. One touch opens the app on a new expense.
struct PlusView: View {
    @Environment(\.look) private var look
    var s: Snap
    private var d: Snap.Face { s.safe.day }
    /// Someone who hasn't set anything up yet has no amount to show, only the +.
    private var starting: Bool { s.pockets.isEmpty && d.ratio == 0 && d.tone != .over }

    var body: some View {
        VStack(spacing: 0) {
            Ink(path: IconPaths.all["plus"]!).stroke(.white, style: StrokeStyle(lineWidth: 18, lineCap: .round)).frame(width: 124, height: 124).frame(maxHeight: .infinity)
            if !starting {
                HStack(alignment: .firstTextBaseline, spacing: 4) {
                    Money(d.left, 16, .heavy, .white)
                    Text(d.tone == .over ? s.t("today", "hoy") : s.t("left today", "para hoy")).jak(12.5, .semi, .white.opacity(0.92)).lineLimit(1).fixedSize()
                }
            }
        }
        .padding(.horizontal, 14).padding(.top, starting ? 0 : 8).padding(.bottom, starting ? 0 : 15)
        .frame(maxWidth: .infinity, maxHeight: .infinity).background(look.band)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(starting ? s.t("Add an expense", "Anotar un gasto") : s.t("Add an expense. \(d.left) left for today", "Anotar un gasto. Te quedan \(d.left) para hoy"))
    }
}
