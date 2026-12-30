import SwiftUI

/// 2. Tus bolsillos. Each one is a pocket you can see into: the colour is the money that's still in there.
struct PocketsView: View {
    @Environment(\.look) private var look
    var s: Snap, size: Size

    var body: some View {
        if s.pockets.isEmpty { Nothing(icon: "pk:pocket", title: s.t("No pockets yet", "Aún no tienes bolsillos"), text: s.t("Make one and it shows here.", "Crea uno y aparece aquí."), size: size).background(look.page) } else {
            switch size {
            case .small: Full(p: s.pockets[0], s: s, big: true)
            case .medium: row(Array(s.pockets.prefix(4)), 1).padding(.horizontal, 14).padding(.vertical, 14).background(look.page)
            case .large: VStack(spacing: 12) { Head(title: s.t("Your pockets", "Tus bolsillos"), right: s.safe.week.left + s.t(" this week", " esta semana")); row(Array(s.pockets.prefix(6)), 2) }.padding(16).background(look.page)
            case .full: full
            }
        }
    }

    private func row(_ ps: [Snap.Pocket], _ rows: Int) -> some View {
        let n = rows == 1 ? max(ps.count, 3) : 3
        return VStack(spacing: 14) {
            ForEach(0..<min(rows, (ps.count + n - 1) / n), id: \.self) { r in
                HStack(spacing: rows == 1 ? 10 : 14) {
                    ForEach(0..<n, id: \.self) { i in
                        if r * n + i < ps.count { Tap(.open("pocket:\(ps[r * n + i].id)")) { Pouch(p: ps[r * n + i]) } } else { Color.clear }
                    }
                }
            }
        }
    }

    private var full: some View {
        let ps = Array(s.pockets.prefix(8)), rows = (ps.count + 1) / 2
        return VStack(spacing: 10) {
            Head(title: s.t("Your pockets", "Tus bolsillos"), right: s.safe.week.left + s.t(" this week", " esta semana")).padding(.horizontal, 6).padding(.top, 4)
            ForEach(0..<rows, id: \.self) { r in
                HStack(spacing: 10) {
                    ForEach(ps[(r * 2)..<min(ps.count, r * 2 + 2)]) { p in
                        Tap(.open("pocket:\(p.id)")) { Full(p: p, s: s, big: false).clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous)) }
                    }
                }
            }
        }.padding(12).background(look.page)
    }

    /// One pocket filling its whole space. The words are drawn twice, one colour above the level and another below, so
    /// they read wherever the level is.
    struct Full: View {
        @Environment(\.look) private var look
        var p: Snap.Pocket, s: Snap, big: Bool
        var body: some View {
            let over = p.tone == .over
            ZStack {
                Liquid(p: p, seam: big ? 13 : 9, words: true, big: big)
                words(over ? look.red : look.onSoft(p.hue), over ? look.onSoft(p.hue) : look.onSoft(p.hue))
                if p.ratio > 0 {
                    words(look.onVivid(p.hue), look.onVivid(p.hue)).background { Rectangle().fill(look.vivid(p.hue)) }
                        .mask { GeometryReader { g in VStack(spacing: 0) { Spacer(minLength: 0); Wave(rise: Liquid.rise(p, g.size.height)).frame(height: Liquid.stands(p, g.size.height, words: true, big: big)) } } }
                }
            }
        }
        private func words(_ number: Color, _ rest: Color) -> some View {
            VStack(alignment: .leading, spacing: 0) {
                HStack(spacing: 7) {
                    Icon(p.icon, big ? 20 : 17, rest)
                    Text(p.name).jak(big ? 14 : 13, .bold, rest).lineLimit(1).minimumScaleFactor(0.75)
                }.padding(.top, big ? 5 : 3)
                Spacer(minLength: 0)
                Money(p.left, big ? 32 : 23, .heavy, number)
                Text(big ? "\(s.t("of", "de")) \(p.of) · \(p.ends)" : p.tone == .over ? s.t("over", "te pasaste") : p.today).jak(big ? 12 : 11.5, .semi, rest).lineLimit(1).minimumScaleFactor(0.75)
            }.padding(big ? 16 : 13).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        }
    }

    /// A pocket with its hem, its icon, and what's in it.
    struct Pouch: View {
        @Environment(\.look) private var look
        var p: Snap.Pocket
        var body: some View {
            VStack(spacing: 3) {
                GeometryReader { g in
                    let r = min(g.size.width, g.size.height) * 0.44
                    let shape = UnevenRoundedRectangle(topLeadingRadius: 9, bottomLeadingRadius: r, bottomTrailingRadius: r, topTrailingRadius: 9, style: .continuous)
                    Liquid(p: p, seam: 7).clipShape(shape)
                        .overlay {
                            let z = min(32, g.size.height * 0.36)
                            Icon(p.icon, z, p.tone == .over ? look.red : look.onSoft(p.hue)).offset(y: 3)
                            if p.ratio > 0 {
                                ZStack { look.vivid(p.hue); Icon(p.icon, z, look.onVivid(p.hue)).offset(y: 3) }
                                    .mask { VStack(spacing: 0) { Spacer(minLength: 0); Wave(rise: Liquid.rise(p, g.size.height)).frame(height: g.size.height * min(1, p.ratio)) } }.clipShape(shape)
                            }
                        }
                }
                Money(p.left, 15, .heavy, p.tone == .over ? look.red : look.ink).padding(.top, 4)
                Text(p.name).jak(11, .semi, look.ink3).lineLimit(1).minimumScaleFactor(0.75)
            }
        }
    }

    /// The colour going down inside a pocket, with the seam at the top.
    struct Liquid: View {
        @Environment(\.look) private var look
        var p: Snap.Pocket, seam: CGFloat, words = false, big = false
        /// How high the colour stands. With words over it (`big` is the small widget's size), its edge stops just above or below a line of text instead of running through it.
        static func stands(_ p: Snap.Pocket, _ h: CGFloat, words: Bool = false, big: Bool = false) -> CGFloat {
            var y = h * (1 - max(0, min(1, p.ratio)))
            if words, y > 0, y < h {
                for (a, b) in big ? [(18.0, 48.0), (h - 68, h - 34), (h - 32, h - 11)] : [(12.0, 40.0), (h - 58, h - 29), (h - 29, h - 9)] where y > a && y < b { y = y - a < b - y ? a : b }
            }
            return h - y
        }
        static func rise(_ p: Snap.Pocket, _ h: CGFloat) -> CGFloat { p.ratio >= 1 ? 0 : min(5, h * 0.03) }
        var body: some View {
            GeometryReader { g in
                ZStack(alignment: .bottom) {
                    p.tone == .over ? look.redTint : look.soft(p.hue)
                    Wave(rise: Liquid.rise(p, g.size.height)).fill(look.vivid(p.hue)).frame(height: Liquid.stands(p, g.size.height, words: words, big: big))
                    if seam > 0 {
                        Path { q in let x = g.size.height > 100 ? max(seam, 22) : seam; q.move(to: CGPoint(x: x, y: seam)); q.addLine(to: CGPoint(x: g.size.width - x, y: seam)) }
                            .stroke((p.ratio > 0.93 ? look.onVivid(p.hue) : look.onSoft(p.hue)).opacity(0.45), style: StrokeStyle(lineWidth: 1.5, lineCap: .round, dash: [4, 4.5]))
                    }
                }
            }
        }
    }
}

/// A flat fill whose top edge has one slow wave.
struct Wave: Shape {
    var rise: CGFloat
    func path(in r: CGRect) -> Path {
        Path { p in
            guard r.height > 0 else { return }
            p.move(to: CGPoint(x: 0, y: rise))
            p.addCurve(to: CGPoint(x: r.width, y: rise), control1: CGPoint(x: r.width * 0.36, y: -rise * 2), control2: CGPoint(x: r.width * 0.64, y: rise * 4))
            p.addLine(to: CGPoint(x: r.width, y: r.height)); p.addLine(to: CGPoint(x: 0, y: r.height)); p.closeSubpath()
        }
    }
}
