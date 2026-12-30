import SwiftUI

/// 9. Tu plata. One line: whether you have more than before.
struct WorthView: View {
    @Environment(\.look) private var look
    var s: Snap, size: Size
    private var w: Snap.Worth { s.worth }

    var body: some View {
        switch size {
        case .small: small
        case .medium: medium
        case .large: tall(full: false)
        case .full: tall(full: true)
        }
    }
    private var tone: Color { w.up ? look.brand : look.red }
    @ViewBuilder private func change(_ z: CGFloat = 12) -> some View {
        if !w.change.isEmpty {
            HStack(spacing: 3) { Image(systemName: w.up ? "arrow.up.right" : "arrow.down.right").font(.system(size: z - 1.5, weight: .heavy)).foregroundStyle(tone); Text(w.change).jak(z, .bold, tone).lineLimit(1).minimumScaleFactor(0.7) }
        }
    }
    private var small: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(s.t("Your money", "Tu plata")).jak(13, .bold, look.ink)
            Money(w.total, 27, .heavy, look.ink).padding(.top, 2)
            change()
            Spacer(minLength: 0)
        }.padding(16).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            .background { VStack(spacing: 0) { Spacer(minLength: 0); Trend(line: w.line, color: tone, bleed: true).frame(height: 72) } }.background(look.page)
    }
    private var medium: some View {
        HStack(alignment: .top, spacing: 0) {
            VStack(alignment: .leading, spacing: 0) {
                Text(s.t("Your money", "Tu plata")).jak(13, .bold, look.ink)
                Spacer(minLength: 0)
                Money(w.total, 28, .heavy, look.ink)
                change().padding(.top, 2)
            }.padding(16).frame(width: 164, alignment: .leading)
            VStack(spacing: 5) {
                Trend(line: w.line, color: tone, bleed: false)
                HStack(spacing: 0) { ForEach(Array(w.labels.enumerated()), id: \.offset) { i, l in Text(l).jak(11, i == w.labels.count - 1 ? .heavy : .semi, i == w.labels.count - 1 ? look.ink : look.ink3); if i < w.labels.count - 1 { Spacer(minLength: 0) } } }
            }.padding(.vertical, 16).padding(.trailing, 18)
        }.background(look.page)
    }
    private func tall(full: Bool) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(s.t("Your money", "Tu plata")).jak(13, .bold, look.ink)
            HStack(alignment: .firstTextBaseline) { Money(w.total, 40, .heavy, look.ink); Spacer(minLength: 8); change(13) }
            Trend(line: w.line, color: tone, bleed: false).frame(height: full ? 128 : 96).padding(.top, 10)
            HStack(spacing: 0) { ForEach(Array(w.labels.enumerated()), id: \.offset) { i, l in Text(l).jak(11, i == w.labels.count - 1 ? .heavy : .semi, i == w.labels.count - 1 ? look.ink : look.ink3); if i < w.labels.count - 1 { Spacer(minLength: 0) } } }.padding(.top, 5)
            if full {
                GeometryReader { g in
                    let room = g.size.width - 3 * Double(max(0, w.parts.count - 1)), v = w.parts.map { max(0.03, $0.share) }, all = max(0.001, v.reduce(0, +))
                    HStack(spacing: 3) { ForEach(Array(w.parts.enumerated()), id: \.offset) { i, x in RoundedRectangle(cornerRadius: 7, style: .continuous).fill(look.vivid(x.hue)).frame(width: room * v[i] / all) } }
                }.frame(height: 26).padding(.top, 20)
                HStack(spacing: 12) { ForEach(Array(w.parts.prefix(4).enumerated()), id: \.offset) { _, x in HStack(spacing: 5) { RoundedRectangle(cornerRadius: 3).fill(look.vivid(x.hue)).frame(width: 9, height: 9); Text(x.name).jak(11.5, .semi, look.ink2).lineLimit(1).minimumScaleFactor(0.7) } } }.padding(.top, 8)
            }
            VStack(spacing: 0) {
                ForEach(Array(w.rows.prefix(full ? 5 : 3).enumerated()), id: \.element.id) { i, r in
                    if i > 0 { Hair().padding(.leading, 44) }
                    HStack(spacing: 11) {
                        Tile(icon: r.icon, hue: r.hue, side: 33)
                        VStack(alignment: .leading, spacing: 0) { Text(r.name).jak(13.5, .bold, look.ink).lineLimit(1); if full { Text(r.sub).jak(11.5, .semi, look.ink3).lineLimit(1) } }
                        Spacer(minLength: 6)
                        Money(r.amt, 14.5, .heavy, look.ink)
                    }.frame(maxHeight: .infinity)
                }
            }.padding(.top, 10).frame(maxHeight: .infinity)
        }.padding(16).background(look.page)
    }

    struct Trend: View {
        @Environment(\.look) private var look
        var line: [Double], color: Color, bleed: Bool
        var body: some View {
            GeometryReader { g in
                let r = bleed ? 0.0 : 8.0, w = g.size.width - r, h = g.size.height - (bleed ? 18 : 8)
                let at = { (i: Int) in CGPoint(x: line.count < 2 ? w : w * Double(i) / Double(line.count - 1), y: 5 + (h - 5) * (1 - line[i])) }
                if !line.isEmpty {
                    let curve = Path { p in
                        p.move(to: at(0))
                        for i in line.indices.dropFirst() { let a = at(i - 1), b = at(i), m = (a.x + b.x) / 2; p.addCurve(to: b, control1: CGPoint(x: m, y: a.y), control2: CGPoint(x: m, y: b.y)) }
                    }
                    Path { p in p.addPath(curve); p.addLine(to: CGPoint(x: w, y: g.size.height)); p.addLine(to: CGPoint(x: 0, y: g.size.height)); p.closeSubpath() }.fill(color.opacity(look.mono ? 0.25 : look.night ? 0.2 : 0.12))
                    curve.stroke(color, style: StrokeStyle(lineWidth: 3.5, lineCap: .round, lineJoin: .round))
                    if !bleed { Circle().fill(color).overlay { Circle().strokeBorder(look.mono ? .clear : look.page, lineWidth: 3) }.frame(width: 17, height: 17).position(at(line.count - 1)) }
                }
            }
        }
    }
}
