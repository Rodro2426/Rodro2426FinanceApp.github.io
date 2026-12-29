import SwiftUI

/// POCKETS' bar in Apple's Liquid Glass: same place, same icons and same folding as the web one. It isn't Apple's TabView
/// because that one shows five tabs at most on an iPhone, and POCKETS has six.
struct GlassBar: View {
    let bar: Bar
    let tap: (String?) -> Void
    @Namespace private var space
    @Environment(\.accessibilityReduceMotion) private var still
    private let cobalt = Color(red: 47 / 255, green: 79 / 255, blue: 224 / 255)
    /// Behind the open tab: the web bar's colours (.drop in styles.css), so its icon reads over anything.
    private var chosen: Color { bar.dark ? Color(red: 30 / 255, green: 42 / 255, blue: 98 / 255).opacity(0.8) : Color(red: 227 / 255, green: 232 / 255, blue: 253 / 255).opacity(0.85) }
    private var accent: Color { bar.dark ? Color(red: 142 / 255, green: 166 / 255, blue: 1) : cobalt }

    var body: some View {
        GlassEffectContainer(spacing: 6) {
            HStack(spacing: 10) {
                HStack(spacing: 0) {
                    ForEach(Array(bar.tabs.enumerated()), id: \.element.id) { i, tab in
                        if !bar.mini || i == bar.at { button(tab, on: i == bar.at) }
                    }
                }
                .padding(5)
                .frame(width: bar.mini ? bar.h : nil)
                .glassEffect(.regular.interactive(), in: .capsule)
                if bar.mini { Spacer(minLength: 0) }
                Button { tap(nil) } label: {
                    Image(systemName: "plus").font(.system(size: 21, weight: .heavy)).foregroundStyle(.white).frame(width: bar.h, height: bar.h).contentShape(.circle)
                }
                .buttonStyle(.plain)
                .glassEffect(.regular.tint(cobalt).interactive(), in: .circle)
                .accessibilityLabel(bar.add)
            }
        }
        .frame(width: bar.w, height: bar.h)
        .offset(x: bar.x, y: bar.y)
        .environment(\.colorScheme, bar.dark ? .dark : .light)
        .animation(still ? nil : .smooth(duration: 0.35), value: bar)
        .sensoryFeedback(.selection, trigger: bar.at)
    }

    private func button(_ tab: Bar.Item, on: Bool) -> some View {
        Button { tap(tab.label) } label: {
            Icon(base64: tab.icon).foregroundStyle(on ? accent : .primary)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background { if on { Capsule().fill(chosen).matchedGeometryEffect(id: "on", in: space) } }
                .contentShape(.capsule)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(tab.name)
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}

/// An icon drawn by the page, coloured here.
private struct Icon: View {
    let base64: String
    var body: some View {
        if let image { image.renderingMode(.template).resizable().frame(width: 21, height: 21) }
    }
    private var image: Image? {
        guard let data = Data(base64Encoded: base64) else { return nil }
        #if os(iOS)
        return UIImage(data: data).map(Image.init(uiImage:))
        #else
        return NSImage(data: data).map(Image.init(nsImage:))
        #endif
    }
}
