import SwiftUI

/// 5. Hasta el pago. The days left are the days you can see, and the coin is at the end of them.
struct PayView: View {
    @Environment(\.look) private var look
    var s: Snap, size: Size
    private var p: Snap.Pay { s.pay }

    var body: some View {
        if p.total == 0 { Nothing(icon: "pk:money", title: s.t("When do you get paid?", "¿Cuándo te pagan?"), text: s.t("Add your pay and count the days.", "Agrega tu pago y cuenta los días."), size: size).background(look.page) } else {
            switch size {
            case .small: small
            case .medium: medium
            case .large: large(full: false)
            case .full: large(full: true)
            }
        }
    }
    private var gone: Int { max(0, p.total - p.days) }
    private var days: String { p.days == 1 ? s.t("day", "día") : s.t("days", "días") }

    private var small: some View {
        ZStack {
            Canvas { g, z in
                let c = CGPoint(x: z.width / 2, y: z.height / 2), r = min(z.width, z.height) / 2 - 8, n = max(1, p.total), step = 2 * Double.pi / Double(n + 1)
                for i in 0..<n {
                    let a = -Double.pi / 2 + step * Double(i + 1), w = min(9, r * step * 0.56)
                    let q = CGPoint(x: c.x + r * cos(a), y: c.y + r * sin(a))
                    let dot = Path(ellipseIn: CGRect(x: q.x - w / 2, y: q.y - w / 2, width: w, height: w))
                    g.fill(dot, with: .color(i < gone ? look.brand.opacity(look.mono ? 0.3 : 0.22) : look.brand))
                }
            }
            GeometryReader { g in Coin().frame(width: 21, height: 21).position(x: g.size.width / 2, y: g.size.height / 2 - min(g.size.width, g.size.height) / 2 + 8) }
            VStack(spacing: -2) {
                Text("\(p.days)").jak(46, .heavy, look.ink)
                Text(days).jak(13, .bold, look.ink)
                Text(s.t("to payday", "para tu pago")).jak(11, .semi, look.ink3).padding(.top, 3)
            }.offset(y: 1)
        }.padding(16).frame(maxWidth: .infinity, maxHeight: .infinity).background(look.page)
    }

    /// One mark per day; the coin is the last one.
    private var track: some View {
        HStack(spacing: p.total > 20 ? 3 : 5) {
            ForEach(0..<p.total, id: \.self) { i in
                Capsule().fill(i < gone ? look.brand.opacity(look.mono ? 0.3 : 0.2) : look.brand).frame(height: i == gone ? 30 : 20).frame(maxWidth: .infinity)
            }
            Coin().frame(width: 26, height: 30)
        }
    }

    private var medium: some View {
        VStack(alignment: .leading, spacing: 0) {
            Head(title: s.t("\(p.days) \(days) to payday", "\(p.days) \(days) para tu pago"), right: p.on)
            Spacer(minLength: 0)
            HStack(alignment: .firstTextBaseline, spacing: 6) { Money(p.perDay, 36, .heavy, look.ink); Text(s.t("a day", "al día")).jak(14, .bold, look.ink3) }
            Text(p.note).jak(12, .semi, p.tone == .over ? look.red : look.ink3).lineLimit(1).minimumScaleFactor(0.8)
            Spacer(minLength: 0)
            track
        }.padding(16).background(look.page)
    }

    private func large(full: Bool) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Head(title: s.t("\(p.days) \(days) to payday", "\(p.days) \(days) para tu pago"), right: p.name)
            HStack(alignment: .firstTextBaseline, spacing: 6) { Money(p.perDay, 44, .heavy, look.ink); Text(s.t("a day", "al día")).jak(16, .bold, look.ink3) }.padding(.top, 2)
            Text(p.note).jak(12.5, .semi, p.tone == .over ? look.red : look.ink3).lineLimit(1).minimumScaleFactor(0.8)
            Burn(p: p).padding(.top, 14).frame(maxHeight: .infinity)
            GeometryReader { g in
                let x = (g.size.width - 13) * Double(max(0, p.real.count - 1)) / Double(max(1, p.total))
                if x > 70 { Text(p.from).jak(11, .semi, look.ink3) }
                Text(s.t("today", "hoy")).jak(11, .heavy, look.ink).position(x: min(g.size.width - 60, max(12, x)), y: 7)
                Text(p.on).jak(11, .semi, look.ink3).frame(maxWidth: .infinity, alignment: .trailing)
            }.frame(height: 14).padding(.top, 4)
            HStack(spacing: 0) {
                fig(s.t("You have", "Te queda"), p.left)
                look.line.frame(width: 1, height: 32).padding(.horizontal, 14)
                fig(s.t("Comes in", "Te llega"), p.amt)
            }.padding(.top, 12)
            if full {
                Hair().padding(.vertical, 14)
                Head(title: s.t("Goes out before then", "Sale antes del pago"), right: p.before).padding(.bottom, 6)
                VStack(spacing: 0) {
                    ForEach(p.rows.prefix(4)) { r in
                        HStack(spacing: 11) {
                            Text(r.day).jak(15, .heavy, look.onSoft(r.hue)).frame(width: 34, height: 32).background(look.soft(r.hue), in: RoundedRectangle(cornerRadius: 11, style: .continuous))
                            Text(r.name).jak(13.5, .bold, look.ink).lineLimit(1)
                            Spacer(minLength: 6)
                            Money(r.amt, 14, .heavy, look.ink)
                        }.frame(height: 42)
                    }
                }
            }
        }.padding(16).background(look.page)
    }
    private func fig(_ l: String, _ v: String) -> some View { VStack(alignment: .leading, spacing: 1) { Text(l).jak(11.5, .semi, look.ink3); Money(v, 18, .heavy, look.ink) }.frame(maxWidth: .infinity, alignment: .leading) }

    /// What's left, day by day, against spending the same every day.
    struct Burn: View {
        @Environment(\.look) private var look
        var p: Snap.Pay
        var body: some View {
            GeometryReader { g in
                let w = g.size.width - 13, h = g.size.height - 13, n = Double(max(1, p.total))
                let at = { (i: Int, v: Double) in CGPoint(x: w * Double(i) / n, y: 2 + (h - 2) * (1 - min(1, max(0, v)))) }
                ZStack(alignment: .topLeading) {
                    Path { q in q.move(to: at(0, 1)); q.addLine(to: CGPoint(x: w - 13, y: h - 6)) }.stroke(look.ink3.opacity(0.7), style: StrokeStyle(lineWidth: 1.5, lineCap: .round, dash: [2, 5]))
                    if let last = p.real.last {
                        let e = at(p.real.count - 1, last)
                        Path { q in q.move(to: CGPoint(x: 0, y: h)); for (i, v) in p.real.enumerated() { q.addLine(to: at(i, v)) }; q.addLine(to: CGPoint(x: e.x, y: h)); q.closeSubpath() }.fill(look.state(p.tone).opacity(look.mono ? 0.25 : 0.13))
                        Path { q in for (i, v) in p.real.enumerated() { i == 0 ? q.move(to: at(i, v)) : q.addLine(to: at(i, v)) } }.stroke(look.state(p.tone), style: StrokeStyle(lineWidth: 3.5, lineCap: .round, lineJoin: .round))
                        Circle().fill(look.state(p.tone)).overlay { Circle().strokeBorder(look.mono ? .clear : look.page, lineWidth: 3) }.frame(width: 17, height: 17).position(e)
                    }
                    Path { q in q.move(to: CGPoint(x: 0, y: h)); q.addLine(to: CGPoint(x: w - 16, y: h)) }.stroke(look.line, lineWidth: 1.5)
                    ForEach(Array(p.marks.enumerated()), id: \.offset) { _, m in
                        Circle().fill(look.vivid(m.hue)).overlay { Circle().strokeBorder(look.mono ? .clear : look.page, lineWidth: 2) }.frame(width: 13, height: 13).position(x: w * m.at, y: h)
                    }
                    Coin().frame(width: 26, height: 26).position(x: w, y: h)
                }
            }
        }
    }
}
