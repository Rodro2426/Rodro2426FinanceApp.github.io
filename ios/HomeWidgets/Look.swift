import SwiftUI
import CoreText

/// The four sizes a widget can take.
enum Size: String, CaseIterable, Sendable { case small, medium, large, full }

/// The app's colours (app/src/styles.css), by day, by night, and in one tone when the Home Screen is tinted or clear.
struct Look {
    var night = false
    /// Tinted or clear icons: the phone paints everything one colour, so only light and dark can tell things apart.
    var mono = false

    static func hex(_ v: Int, _ a: Double = 1) -> Color { Color(.sRGB, red: Double(v >> 16 & 255) / 255, green: Double(v >> 8 & 255) / 255, blue: Double(v & 255) / 255, opacity: a) }
    private func pick(_ day: Int, _ dark: Int) -> Color { Look.hex(night ? dark : day) }

    var page: Color { mono ? .clear : pick(0xffffff, 0x131a30) }
    var sunk: Color { mono ? .white.opacity(0.14) : pick(0xf2f4f8, 0x1c2440) }
    var ink: Color { mono ? .white : pick(0x141a33, 0xeef0f7) }
    var ink2: Color { mono ? .white.opacity(0.8) : pick(0x454c66, 0xb3b9cd) }
    var ink3: Color { mono ? .white.opacity(0.65) : pick(0x5b6380, 0x9199b3) }
    var line: Color { mono ? .white.opacity(0.2) : pick(0xe1e5ef, 0x252e4d) }
    var brand: Color { mono ? .white : pick(0x2f4fe0, 0x8ea6ff) }
    var brandTint: Color { mono ? .white.opacity(0.18) : pick(0xe3e8fd, 0x1a2550) }
    var red: Color { mono ? .white : pick(0xd4301a, 0xff8a78) }
    var redTint: Color { mono ? .white.opacity(0.18) : pick(0xfde7e2, 0x3a1a1c) }
    /// The band: cobalt, the same by day and by night.
    var band: Color { mono ? .clear : Look.hex(0x2f4fe0) }
    var bandDeep: Color { mono ? .clear : Look.hex(0x1d349f) }
    var glass: Color { .white.opacity(0.14) }
    static let gold = hex(0xFCD116)
    /// The streak's stamp: lavender ink, what's written on it, that ink as text, and its paper.
    var stamp: Color { mono ? .white : pick(0x6a58a8, 0xb9aae6) }
    var stampInk: Color { mono ? .white : pick(0xffffff, 0x1c1633) }
    var stampText: Color { mono ? .white : pick(0x5a4898, 0xb9aae6) }
    var stampTint: Color { mono ? .clear : pick(0xece3fb, 0x2a2547) }

    /// On the band: blue doing fine, yellow careful, red over.
    func meter(_ t: Snap.Tone) -> Color { mono ? .white : t == .fine ? Look.hex(0x8fc0ff) : t == .careful ? Look.gold : Look.hex(0xff5a5f) }
    /// The same three on a white page.
    func state(_ t: Snap.Tone) -> Color { mono ? .white : t == .fine ? brand : t == .careful ? pick(0x8a5a00, 0xffd34d) : red }

    /// A pocket's bright colour, its soft one, and the ink that reads on each.
    func vivid(_ h: Double) -> Color { mono ? .white.opacity(0.2) : h >= 1_000_000 ? Look.hex(Int(h) - 1_000_000) : Look.ok(night ? 0.79 : 0.86, night ? 0.1 : 0.095, h) }
    func onVivid(_ h: Double) -> Color { mono ? .white : h >= 1_000_000 ? Look.reads(Int(h) - 1_000_000) : Look.ok(0.27, 0.075, h) }
    func soft(_ h: Double) -> Color { mono ? .white.opacity(0.1) : h >= 1_000_000 ? Look.hex(Int(h) - 1_000_000, night ? 0.32 : 0.2) : night ? Look.ok(0.31, 0.055, h) : Look.ok(0.94, 0.04, h) }
    func onSoft(_ h: Double) -> Color { mono ? .white : h >= 1_000_000 ? ink : night ? Look.ok(0.87, 0.09, h) : Look.ok(0.39, 0.1, h) }
    /// A deep version, for a card you could hold.
    func deep(_ h: Double) -> Color { mono ? .white.opacity(0.22) : h >= 1_000_000 ? Look.hex(Int(h) - 1_000_000) : Look.ok(night ? 0.42 : 0.46, 0.115, h) }

    /// White or near-black, whichever reads better on a colour someone typed.
    static func reads(_ v: Int) -> Color {
        let l = [v >> 16 & 255, v >> 8 & 255, v & 255].map { c -> Double in let x = Double(c) / 255; return x <= 0.03928 ? x / 12.92 : pow((x + 0.055) / 1.055, 2.4) }
        let L = 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]
        return 1.05 / (L + 0.05) >= (L + 0.05) / 0.05 ? .white : hex(0x1b1a19)
    }
    /// oklch, the way the app's stylesheet writes its colours, in the phone's.
    static func ok(_ L: Double, _ C: Double, _ h: Double) -> Color {
        let a = C * cos(h * .pi / 180), b = C * sin(h * .pi / 180)
        let l = pow(L + 0.3963377774 * a + 0.2158037573 * b, 3), m = pow(L - 0.1055613458 * a - 0.0638541728 * b, 3), s = pow(L - 0.0894841775 * a - 1.291485548 * b, 3)
        let rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
            .map { v -> Double in let x = min(1, max(0, v)); return x <= 0.0031308 ? 12.92 * x : 1.055 * pow(x, 1 / 2.4) - 0.055 }
        return Color(.sRGB, red: rgb[0], green: rgb[1], blue: rgb[2])
    }
}

/// What you touched on the widgets that the app hasn't saved yet: the bills you paid, how many expenses, and the days they mark for the streak.
struct Touched: Sendable { var paid: Set<String> = [], expenses = 0, days: Set<String> = [] }
private struct TouchedKey: EnvironmentKey { static let defaultValue = Touched() }
extension EnvironmentValues { var touched: Touched { get { self[TouchedKey.self] } set { self[TouchedKey.self] = newValue } } }

private struct LookKey: EnvironmentKey { static let defaultValue = Look() }
extension EnvironmentValues { var look: Look { get { self[LookKey.self] } set { self[LookKey.self] = newValue } } }

/// Plus Jakarta Sans, the app's letter.
enum Face: String { case medium = "PocketsJakarta-Medium", semi = "PocketsJakarta-SemiBold", bold = "PocketsJakarta-Bold", heavy = "PocketsJakarta-ExtraBold" }
extension View {
    /// Text at a fixed size: a widget has a fixed frame, so it shrinks to fit instead of growing past it.
    func jak(_ size: CGFloat, _ face: Face = .semi, _ color: Color? = nil) -> some View {
        font(.custom(face.rawValue, fixedSize: size).monospacedDigit()).kerning(size >= 20 ? -size * 0.035 : size >= 15 ? -size * 0.015 : 0)
            .foregroundStyle(color.map(AnyShapeStyle.init) ?? AnyShapeStyle(.foreground))
    }
}

/// An amount: the cents smaller, like in the app, and it shrinks before it cuts.
struct Money: View {
    var text: String, size: CGFloat
    var face: Face = .heavy, color: Color? = nil
    init(_ text: String, _ size: CGFloat, _ face: Face = .heavy, _ color: Color? = nil) { self.text = text; self.size = size; self.face = face; self.color = color }
    /// Where the cents start: a dot or comma with exactly two digits after it, at the end.
    private var cut: String.Index? {
        guard text.count > 3 else { return nil }
        let i = text.index(text.endIndex, offsetBy: -3)
        return (text[i] == "," || text[i] == ".") && text[text.index(after: i)...].allSatisfy(\.isNumber) ? i : nil
    }
    var body: some View {
        Group {
            if let cut, size >= 17 {
                Text("\(Text(text[..<cut]))\(Text(text[cut...]).font(.custom(face.rawValue, fixedSize: size * 0.58)))")
            } else { Text(text) }
        }
        .jak(size, face, color).lineLimit(1).minimumScaleFactor(0.45)
    }
}

/// Draws the "M x y L x y C … Z" strings of IconPaths.
struct Ink: Shape {
    var path: String, w: CGFloat = 24, h: CGFloat = 24
    func path(in r: CGRect) -> Path {
        var p = Path(), nums: [CGFloat] = [], cmd: Character = " ", num = ""
        let k = min(r.width / w, r.height / h), ox = r.midX - w * k / 2, oy = r.midY - h * k / 2
        func pt(_ i: Int) -> CGPoint { CGPoint(x: ox + nums[i] * k, y: oy + nums[i + 1] * k) }
        func end() { if let v = Double(num) { nums.append(v) }; num = "" }
        func draw() {
            end()
            switch cmd {
            case "M" where nums.count >= 2: p.move(to: pt(0))
            case "L" where nums.count >= 2: p.addLine(to: pt(0))
            case "C": var i = 0; while i + 5 < nums.count { p.addCurve(to: pt(i + 4), control1: pt(i), control2: pt(i + 2)); i += 6 }
            case "Z": p.closeSubpath()
            default: break
            }
            nums = []
        }
        for c in path {
            if c.isLetter { draw(); cmd = c } else if c == " " { end() } else { num.append(c) }
        }
        draw()
        return p
    }
}

/// One of the app's line icons ("pk:cart"), or whatever else the pocket wears (an emoji, a first letter).
struct Icon: View {
    var code: String, size: CGFloat, color: Color
    init(_ code: String, _ size: CGFloat, _ color: Color) { self.code = code; self.size = size; self.color = color }
    var body: some View {
        if let d = IconPaths.all[code.replacingOccurrences(of: "pk:", with: "")] {
            Ink(path: d).stroke(color, style: StrokeStyle(lineWidth: size / 24 * 1.9, lineCap: .round, lineJoin: .round)).frame(width: size, height: size)
        } else {
            Text(code).font(.custom(Face.heavy.rawValue, fixedSize: size * 0.8)).foregroundStyle(color).lineLimit(1).minimumScaleFactor(0.5).frame(width: size, height: size)
        }
    }
}

/// The giant faint p behind the band's number.
struct Ghost: View {
    var height: CGFloat
    var body: some View { Ink(path: IconPaths.mark, w: 585, h: 758).fill(.white.opacity(0.08)).frame(width: height * 585 / 758, height: height) }
}

/// The small title every widget opens with.
struct Head: View {
    @Environment(\.look) private var look
    var title: String, right: String? = nil, color: Color? = nil
    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            Text(title).jak(13, .bold, color ?? look.ink).lineLimit(1).minimumScaleFactor(0.75).layoutPriority(1)
            Spacer(minLength: 0)
            if let right { Text(right).jak(12, .semi, color?.opacity(0.8) ?? look.ink3).lineLimit(1).minimumScaleFactor(0.7) }
        }
    }
}

struct Pill: View {
    var text: String, fg: Color, bg: Color
    var body: some View { Text(text).jak(11.5, .bold, fg).lineLimit(1).minimumScaleFactor(0.75).padding(.horizontal, 9).padding(.vertical, 4).background(bg, in: Capsule()) }
}

/// A level that fills from the left.
struct Level: View {
    var share: Double, fill: Color, track: Color, h: CGFloat = 6
    var body: some View {
        GeometryReader { g in
            Capsule().fill(track).overlay(alignment: .leading) { Capsule().fill(fill).frame(width: share <= 0 ? 0 : max(h, g.size.width * min(1, share))) }
        }.frame(height: h)
    }
}

/// The coin from the app's logo, simplified: gold, a rim and a light.
struct Coin: View {
    @Environment(\.look) private var look
    var body: some View {
        GeometryReader { g in
            let d = min(g.size.width, g.size.height)
            Circle().fill(look.mono ? .white : Look.gold)
                .overlay { Circle().strokeBorder(look.mono ? .white.opacity(0.4) : Look.hex(0xd9a400), lineWidth: max(0.75, d * 0.08)) }
                .overlay { Circle().trim(from: 0.54, to: 0.7).stroke(.white.opacity(0.75), style: StrokeStyle(lineWidth: max(0.7, d * 0.08), lineCap: .round)).padding(d * 0.24) }
                .frame(width: d, height: d).position(x: g.size.width / 2, y: g.size.height / 2)
        }
    }
}

/// Our icon in a rounded tile, in the colour of what it stands for.
struct Tile: View {
    @Environment(\.look) private var look
    var icon: String, hue: Double, side: CGFloat = 32
    var body: some View { Icon(icon, side * 0.56, look.onVivid(hue)).frame(width: side, height: side).background(look.vivid(hue), in: RoundedRectangle(cornerRadius: side * 0.34, style: .continuous)) }
}

struct Hair: View {
    @Environment(\.look) private var look
    var body: some View { look.line.frame(height: 1) }
}

/// What a widget says when there's nothing of its kind yet: one line, and what to do.
struct Nothing: View {
    @Environment(\.look) private var look
    var icon: String, title: String, text: String, size: Size
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Icon(icon, 26, look.brand).frame(width: 44, height: 44).background(look.brandTint, in: RoundedRectangle(cornerRadius: 15, style: .continuous))
            Spacer(minLength: 0)
            Text(title).jak(15, .heavy, look.ink).lineLimit(2).minimumScaleFactor(0.8)
            Text(text).jak(12, .medium, look.ink3).lineLimit(size == .small ? 2 : 3).minimumScaleFactor(0.85)
        }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading).padding(16)
    }
}
