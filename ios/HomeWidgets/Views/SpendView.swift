import SwiftUI

/// 10. En qué se fue. The month cut into pieces: the bigger the piece, the more it took.
struct SpendView: View {
    @Environment(\.look) private var look
    var s: Snap, size: Size
    private var c: Snap.Spend { s.spend }

    var body: some View {
        if c.cats.isEmpty { Nothing(icon: "pk:donut", title: s.t("Nothing spent yet", "Aún no hay gastos"), text: s.t("Your month will show here.", "Aquí verás cómo va tu mes."), size: size).background(look.page) } else {
            switch size {
            case .small: Mosaic(cats: Array(c.cats.prefix(4)), size: size).padding(9).background(look.page)
            case .medium: Mosaic(cats: Array(c.cats.prefix(6)), size: size).padding(9).background(look.page)
            case .large: VStack(spacing: 10) { top; Mosaic(cats: Array(c.cats.prefix(7)), size: size) }.padding(.top, 7).padding(9).background(look.page)
            case .full: full
            }
        }
    }
    private var top: some View {
        HStack(alignment: .bottom) {
            VStack(alignment: .leading, spacing: 0) { Text(s.t("Spent in \(c.month)", "Gastado en \(c.month)")).jak(13, .bold, look.ink); Money(c.total, 32, .heavy, look.ink) }
            Spacer(minLength: 8)
            if !c.than.isEmpty { Pill(text: c.than, fg: c.less ? look.brand : look.red, bg: c.less ? look.brandTint : look.redTint).padding(.bottom, 5) }
        }.padding(.horizontal, 7)
    }
    private var full: some View {
        VStack(spacing: 10) {
            top
            Mosaic(cats: Array(c.cats.prefix(7)), size: .large).frame(height: 262)
            VStack(spacing: 4) {
                HStack(spacing: 4) { ForEach(Array((s.lang == "es" ? ["L", "M", "M", "J", "V", "S", "D"] : ["M", "T", "W", "T", "F", "S", "S"]).enumerated()), id: \.offset) { Text($1).jak(11, .bold, look.ink3).frame(maxWidth: .infinity) } }
                ForEach(0..<((c.first + c.heat.count + 6) / 7), id: \.self) { w in
                    HStack(spacing: 4) {
                        ForEach(0..<7, id: \.self) { i in
                            let d = w * 7 + i - c.first + 1
                            if d >= 1 && d <= c.heat.count {
                                RoundedRectangle(cornerRadius: 8, style: .continuous).fill(d > c.today ? look.sunk.opacity(0.55) : c.heat[d - 1] <= 0 ? look.sunk : (look.mono ? Color.white : look.brand).opacity(0.16 + 0.84 * c.heat[d - 1]))
                                    .overlay { Text("\(d)").jak(10.5, .bold, d > c.today ? look.ink3.opacity(0.7) : c.heat[d - 1] > 0.5 ? (look.night ? Look.hex(0x0b1230) : .white) : look.ink2) }
                                    .overlay { if d == c.today { RoundedRectangle(cornerRadius: 8, style: .continuous).strokeBorder(look.ink, lineWidth: 2) } }
                            } else { Color.clear }
                        }
                    }
                }
            }.padding(.horizontal, 7).padding(.bottom, 5)
        }.padding(.top, 7).padding(9).background(look.page)
    }

    /// Rectangles as big as what they stand for (squarified, so none ends up a sliver).
    struct Mosaic: View {
        @Environment(\.look) private var look
        var cats: [Snap.Cat], size: Size
        var body: some View {
            GeometryReader { g in
                ForEach(Array(zip(cats, Mosaic.cut(cats.map(\.share), CGRect(origin: .zero, size: g.size))).enumerated()), id: \.offset) { _, x in
                    let (c, r) = x, big = r.width > 96 && r.height > 74, tiny = r.width < 54 || r.height < 44
                    VStack(alignment: .leading, spacing: 0) {
                        HStack(alignment: .top) {
                            Icon(c.icon, big ? 22 : tiny ? 16 : 18, look.onVivid(c.hue))
                            if big && r.width > 130 && !c.change.isEmpty { Spacer(minLength: 0); Text(c.change).jak(11.5, .bold, look.onVivid(c.hue)).lineLimit(1) }
                        }
                        if !tiny {
                            Spacer(minLength: 0)
                            if big { Text(c.name).jak(12.5, .bold, look.onVivid(c.hue)).lineLimit(1).minimumScaleFactor(0.7); Money(c.amt, r.width > 150 ? 22 : 17, .heavy, look.onVivid(c.hue)) }
                            else { Text(c.pct).jak(14, .heavy, look.onVivid(c.hue)).lineLimit(1).minimumScaleFactor(0.7) }
                        }
                    }
                    .padding(tiny ? 0 : big ? 11 : 9).frame(width: max(0, r.width - 5), height: max(0, r.height - 5), alignment: tiny ? .center : .topLeading)
                    .background(look.vivid(c.hue), in: RoundedRectangle(cornerRadius: min(18, min(r.width, r.height) * 0.3), style: .continuous))
                    .offset(x: r.minX + 2.5, y: r.minY + 2.5)
                }
            }.padding(-2.5)
        }
        static func cut(_ shares: [Double], _ box: CGRect) -> [CGRect] {
            let sum = shares.reduce(0, +)
            // A slice too thin to read still gets a readable piece.
            let v = shares.map { max($0 / max(sum, 0.0001), 0.045) }, k = box.width * box.height / v.reduce(0, +)
            let area = v.map { $0 * k }
            var out: [CGRect] = [], left = box, i = 0
            while i < area.count {
                let side = min(left.width, left.height)
                var row = [area[i]], j = i + 1
                func worst(_ r: [Double]) -> Double { let t = r.reduce(0, +); return r.map { max(side * side * $0 / (t * t), t * t / (side * side * $0)) }.max() ?? .infinity }
                while j < area.count, worst(row + [area[j]]) <= worst(row) { row.append(area[j]); j += 1 }
                let t = row.reduce(0, +) / side
                var p = 0.0
                for a in row {
                    let l = a / t
                    out.append(left.width >= left.height ? CGRect(x: left.minX, y: left.minY + p, width: t, height: l) : CGRect(x: left.minX + p, y: left.minY, width: l, height: t))
                    p += l
                }
                left = left.width >= left.height ? CGRect(x: left.minX + t, y: left.minY, width: left.width - t, height: left.height) : CGRect(x: left.minX, y: left.minY + t, width: left.width, height: left.height - t)
                i = j
            }
            return out
        }
    }
}
