import SwiftUI

/// What floats over the page, in Apple's Liquid Glass: the bar, today's notice and the number on top. Same place, icons and
/// folding as on the web. The bar isn't Apple's TabView because that one shows five tabs at most on an iPhone, and POCKETS has six.
struct Glass: View {
    let page: Page
    let bar: Bar
    @Environment(\.accessibilityReduceMotion) private var still

    var body: some View {
        ZStack(alignment: .topLeading) {
            // One container: as the bar folds and the notice comes down beside it, the glass flows from one to the other.
            GlassEffectContainer(spacing: 6) {
                ZStack(alignment: .topLeading) {
                    TabStrip(page: page, bar: bar)
                    Button { page.click(".tabbar .add-flower") } label: {
                        Image(systemName: "plus").font(.system(size: 21 * bar.k, weight: .heavy)).foregroundStyle(.white).frame(width: bar.h, height: bar.h).contentShape(.circle)
                    }
                    .buttonStyle(.plain)
                    .glassEffect(.regular.tint(.cobalt).interactive(), in: .circle)
                    .accessibilityLabel(bar.add)
                    .offset(x: bar.w - bar.h)
                    // The page's own bubble shows in the gap, but the glass container takes the touches there: pass them on.
                    if bar.ask == true {
                        Button { page.click(".ask button") } label: { Color.clear.contentShape(.capsule) }
                            .buttonStyle(.plain).accessibilityHidden(true)
                            .frame(width: bar.w - 2 * (bar.h + 10 * bar.k), height: bar.h).offset(x: bar.h + 10 * bar.k)
                    }
                    if let notice = bar.notice {
                        NoticeStrip(page: page, bar: bar, notice: notice).id(notice.title + notice.body)
                            .transition(still ? .opacity : .offset(y: 40).combined(with: .opacity))
                    }
                }
                .frame(width: bar.w, height: bar.h, alignment: .topLeading)
            }
            .offset(x: bar.x, y: bar.y + (bar.away && !still ? 130 : 0))
            if let pill = bar.pill {
                BandNumber(page: page, bar: bar, pill: pill)
                    .offset(y: pill.y - (bar.away && !still ? 120 : 0))
                    .transition(still ? .opacity : .offset(y: -14).combined(with: .scale(scale: 0.94)).combined(with: .opacity))
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .opacity(bar.show ? 1 : 0)
        .allowsHitTesting(bar.show)
        .accessibilityHidden(!bar.show)
        .environment(\.colorScheme, bar.dark ? .dark : .light)
    }
}

/// The tabs. Press and the mark goes to your finger, slide and it follows, let go and that tab opens.
private struct TabStrip: View {
    let page: Page
    let bar: Bar
    /// Where the finger is, counted in tabs. Gone by itself when the touch ends or iOS takes it away.
    @GestureState(resetTransaction: Transaction(animation: .smooth(duration: 0.3))) private var finger: CGFloat?
    /// The tab just chosen, until the page says it's open.
    @State private var picked: Int?

    private var slot: CGFloat { (bar.w - bar.h - 10 * bar.k - 10) / CGFloat(bar.tabs.count) }
    private var place: CGFloat { finger ?? page.slide ?? CGFloat(picked ?? bar.at) }
    private var near: Int { Int(place.rounded()) }
    /// Behind the open tab: the web bar's colours (.drop in styles.css), so its icon reads over anything.
    private var chosen: Color { bar.dark ? Color(red: 30 / 255, green: 42 / 255, blue: 98 / 255).opacity(0.8) : Color(red: 227 / 255, green: 232 / 255, blue: 253 / 255).opacity(0.85) }

    var body: some View {
        let one = bar.mini ? bar.h - 10 : slot
        ZStack(alignment: .leading) {
            Capsule().fill(chosen).frame(width: one)
                .scaleEffect(finger == nil ? 1 : 1.06)
                .offset(x: bar.mini ? 0 : slot * place)
            ForEach(Array(bar.tabs.enumerated()), id: \.element.id) { i, tab in
                let on = i == (bar.mini ? bar.at : near)
                HStack(spacing: 8 * bar.k) {
                    Icon(base64: tab.icon, size: 21 * bar.k)
                    // Simple mode has two tabs, with room for their names.
                    if bar.tabs.count < 4 && !bar.mini { Text(tab.name).font(.system(size: 14 * bar.k, weight: .semibold)).lineLimit(1) }
                }
                .foregroundStyle(on ? bar.accent : .primary)
                    .scaleEffect(finger != nil && on ? 1.12 : 1)
                    .frame(width: one).frame(maxHeight: .infinity)
                    .contentShape(.capsule)
                    .offset(x: bar.mini ? 0 : slot * CGFloat(i))
                    .opacity(bar.mini && !on ? 0 : 1)
                    .accessibilityElement()
                    .accessibilityLabel(tab.name)
                    .accessibilityAddTraits(i == bar.at ? [.isButton, .isSelected] : .isButton)
                    .accessibilityHidden(bar.mini && !on)
                    .accessibilityAction { choose(i) }
            }
        }
        .padding(5)
        .frame(width: bar.mini ? bar.h : bar.w - bar.h - 10 * bar.k, height: bar.h, alignment: .leading)
        .contentShape(.capsule)
        .glassEffect(.regular.interactive(), in: .capsule)
        .gesture(touch)
        .onChange(of: bar.at) { picked = nil }
        .sensoryFeedback(.selection, trigger: near)
    }

    private var touch: some Gesture {
        DragGesture(minimumDistance: 0)
            .updating($finger) { value, finger, move in
                guard !bar.mini else { return }
                move.animation = .interactiveSpring(response: 0.18, dampingFraction: 0.86)
                finger = away(value) ? nil : spot(value)
            }
            .onEnded { value in
                if bar.mini { choose(bar.at) } else if !away(value) { choose(Int(spot(value).rounded())) }
            }
    }
    /// A finger that wanders far from the bar changed its mind.
    private func away(_ value: DragGesture.Value) -> Bool { abs(value.translation.height) > 90 }
    private func spot(_ value: DragGesture.Value) -> CGFloat {
        let at = min(max((value.location.x - 5) / slot - 0.5, 0), CGFloat(bar.tabs.count - 1))
        // A tap goes to the middle of the tab; only a finger that moves drags the mark along.
        return abs(value.translation.width) < 8 ? at.rounded() : at
    }
    private func choose(_ i: Int) {
        if i != bar.at {
            withAnimation(.smooth(duration: 0.3)) { picked = i }
            // If the page didn't take it, the mark goes back to the tab that's open.
            Task { try? await Task.sleep(for: .seconds(1)); withAnimation(.smooth(duration: 0.3)) { if picked == i { picked = nil } } }
        }
        page.click(".tabbar nav>[data-tour=\"\(bar.tabs[i].label)\"]")
    }
}

/// Today's notice: over the bar, or beside the folded tab. Thrown away down or to a side, at the speed of your finger.
private struct NoticeStrip: View {
    let page: Page
    let bar: Bar
    let notice: Bar.Notice
    @State private var pull = CGSize.zero
    @State private var sideways: Bool?
    @State private var gone = false

    var body: some View {
        let height = bar.mini ? bar.h : 54 * bar.k
        HStack(spacing: 4) {
            Button { page.click(".notice .open") } label: {
                HStack(spacing: 10) {
                    if !bar.mini {
                        Icon(base64: notice.icon, size: 18 * bar.k).foregroundStyle(notice.ink.color)
                            .frame(width: 36 * bar.k, height: 36 * bar.k).background(notice.back.color, in: .circle)
                    }
                    VStack(alignment: .leading, spacing: 1) {
                        Text(notice.title).font(.jakarta(14.5 * bar.k, .bold))
                        Text(notice.body).font(.jakarta(12.5 * bar.k, .medium)).opacity(0.85)
                    }
                    .lineLimit(1)
                    Spacer(minLength: 0)
                }
                .padding(.leading, bar.mini ? 14 : 9)
                .frame(maxHeight: .infinity).contentShape(.rect)
            }
            if let act = notice.act {
                Button { page.click(".notice button:not(.open, .bye)") } label: {
                    Text(act).font(.jakarta(14 * bar.k, .heavy)).foregroundStyle(bar.accent).lineLimit(1).fixedSize()
                        .padding(.horizontal, 14).frame(maxHeight: .infinity).contentShape(.rect)
                }
            }
        }
        .buttonStyle(.plain)
        .frame(width: bar.mini ? bar.w - 2 * (bar.h + 10 * bar.k) : bar.w, height: height)
        .glassEffect(.regular.interactive(), in: .capsule)
        .offset(x: bar.mini ? bar.h + 10 * bar.k : 0, y: bar.mini ? 0 : -height - 8 * bar.k)
        .offset(pull)
        .opacity(1 - min(1, abs(pull.width) / 420 + max(0, pull.height) / 170))
        .highPriorityGesture(throwAway)
        .accessibilityAction(named: notice.bye) { page.click(".notice .bye") }
    }

    private var throwAway: some Gesture {
        DragGesture(minimumDistance: 8)
            .onChanged { value in
                guard !gone else { return }
                let side = sideways ?? (abs(value.translation.width) > abs(value.translation.height)); sideways = side
                // Up is not a way out: it only gives a little.
                pull = side ? CGSize(width: value.translation.width, height: 0) : CGSize(width: 0, height: value.translation.height > 0 ? value.translation.height : value.translation.height / 6)
            }
            .onEnded { value in
                guard !gone, let side = sideways else { return }
                sideways = nil
                let now = side ? pull.width : pull.height, speed = side ? value.velocity.width : value.velocity.height
                // Where it would stop by itself says whether you threw it.
                if abs(now + speed * 0.12) > 90, side || speed >= 0, now * speed >= 0 {
                    gone = true
                    let end: CGFloat = (now < 0 ? -1 : 1) * (side ? 460 : 190)
                    withAnimation(.interpolatingSpring(duration: 0.35, bounce: 0, initialVelocity: speed / (end - now))) { pull = side ? CGSize(width: end, height: 0) : CGSize(width: 0, height: end) }
                    page.click(".notice .bye")
                } else {
                    withAnimation(.spring(duration: 0.35, bounce: 0.15)) { pull = .zero }
                }
            }
    }
}

/// The band's number, once the band has scrolled away. Tap it to go back up.
private struct BandNumber: View {
    let page: Page
    let bar: Bar
    let pill: Bar.Pill

    var body: some View {
        Button { page.click(".band-pill") } label: {
            HStack(spacing: 8) {
                Image("Coin").resizable().frame(width: 26 * bar.k, height: 26 * bar.k)
                Text(pill.value).font(.jakarta(17 * bar.k, .heavy)).tracking(-0.5).monospacedDigit().contentTransition(.numericText())
                Text(pill.word).font(.jakarta(13.5 * bar.k, .semibold))
            }
            .lineLimit(1)
            .padding(.leading, 8).padding(.trailing, 16).frame(height: 44 * bar.k).contentShape(.capsule)
        }
        .buttonStyle(.plain)
        .glassEffect(.regular.interactive(), in: .capsule)
        .accessibilityHint(pill.name)
        .frame(maxWidth: .infinity)
    }
}

extension Color { static let cobalt = Color(red: 47 / 255, green: 79 / 255, blue: 224 / 255) }
private extension [Double] { var color: Color { count == 3 ? Color(red: self[0], green: self[1], blue: self[2]) : .gray } }
private extension Bar { var accent: Color { dark ? Color(red: 142 / 255, green: 166 / 255, blue: 1) : .cobalt } }
extension Font {
    /// The page's own letters (registered in PocketsApp). `size` already follows the iPhone's text size.
    static func jakarta(_ size: CGFloat, _ weight: Weight) -> Font { .custom("Plus Jakarta Sans", fixedSize: size).weight(weight) }
}

/// An icon drawn by the page, coloured here.
private struct Icon: View {
    let base64: String
    let size: CGFloat
    var body: some View {
        if let image { image.renderingMode(.template).resizable().frame(width: size, height: size) }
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
