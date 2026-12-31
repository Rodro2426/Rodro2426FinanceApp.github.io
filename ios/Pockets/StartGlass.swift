import SwiftUI

/// The welcome's and the first-time setup's buttons in Apple's Liquid Glass, over the page's own. One keeps its place from
/// a screen to the next, so its words change and it moves instead of leaving and coming back.
struct StartGlass: View {
    let page: Page
    let start: Start
    @Environment(\.accessibilityReduceMotion) private var still

    var body: some View {
        GlassEffectContainer(spacing: 8) {
            ZStack(alignment: .topLeading) {
                ForEach(start.start) { item in
                    Button { page.click("[data-g=\"\(item.id)\"]") } label: {
                        Group {
                            if item.id == "back" { Image(systemName: "chevron.left").font(.system(size: 18 * start.k, weight: .semibold)) }
                            else { Text(item.text).font(.jakarta((item.id == "small" ? 14.5 : 17) * start.k, .bold)).lineLimit(1).minimumScaleFactor(0.8).contentTransition(.opacity) }
                        }
                        .foregroundStyle(ink(item))
                        .frame(width: item.w, height: item.h).contentShape(.capsule)
                    }
                    .buttonStyle(.plain)
                    .glassEffect(glass(item), in: .capsule)
                    .disabled(item.off)
                    .accessibilityLabel(item.name)
                    .offset(x: item.x, y: item.y)
                    .transition(still ? .opacity : .scale(scale: 0.9).combined(with: .opacity))
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
        .accessibilityElement(children: .contain)
        .environment(\.colorScheme, start.blue || start.dark ? .dark : .light)
    }

    private func top(_ item: Start.Item) -> Bool { item.id == "back" || item.id == "small" }
    private func glass(_ item: Start.Item) -> Glass_ {
        if item.id == "main" { return item.off ? .regular : .regular.tint(start.blue ? .white : .cobalt).interactive() }
        return top(item) || start.blue ? .clear.interactive() : .regular.interactive()
    }
    private func ink(_ item: Start.Item) -> Color {
        if item.id == "main" { return item.off ? .secondary : start.blue ? .cobalt : .white }
        if top(item) || start.blue { return .white }
        return start.dark ? Color(red: 142 / 255, green: 166 / 255, blue: 1) : .cobalt
    }
}
/// Apple's material: this app already calls its bar `Glass`.
private typealias Glass_ = SwiftUI.Glass
