import SwiftUI

/// 7. Metas. Every coin is a piece of the goal: watch them turn gold.
struct GoalsView: View {
    @Environment(\.look) private var look
    var s: Snap, size: Size

    var body: some View {
        if s.goals.isEmpty { Nothing(icon: "pk:target", title: s.t("No goals yet", "Aún no hay metas"), text: s.t("Start one and fill it with coins.", "Empieza una y llénala de monedas."), size: size).background(look.page) } else {
            switch size {
            case .small: small(s.goals[0])
            case .medium: medium(s.goals[0])
            case .large: large(s.goals[0])
            case .full: full
            }
        }
    }
    private func pct(_ g: Snap.Goal) -> String { "\(Int((min(1, max(0, g.ratio)) * 100).rounded(.down)))%" }
    private func name(_ g: Snap.Goal, _ z: CGFloat = 13) -> some View { HStack(spacing: 6) { Icon(g.icon, z + 4, look.onSoft(g.hue)); Text(g.name).jak(z, .bold, look.ink).lineLimit(1).minimumScaleFactor(0.75) } }

    private func small(_ g: Snap.Goal) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            name(g)
            Coins(share: g.ratio, cols: 7, rows: 4).padding(.vertical, 9)
            HStack(alignment: .firstTextBaseline, spacing: 6) { Text(pct(g)).jak(24, .heavy, look.ink); Text("\(s.t("of", "de")) \(g.target)").jak(11.5, .semi, look.ink3).lineLimit(1).minimumScaleFactor(0.6) }
        }.padding(16).background(look.page)
    }
    private func medium(_ g: Snap.Goal) -> some View {
        HStack(spacing: 18) {
            Coins(share: g.ratio, cols: 7, rows: 6).frame(width: 162)
            VStack(alignment: .leading, spacing: 0) {
                name(g)
                Spacer(minLength: 0)
                Text(pct(g)).jak(38, .heavy, look.ink)
                Text(s.t("\(g.left) to go", "Faltan \(g.left)")).jak(12, .semi, look.ink3).lineLimit(1).minimumScaleFactor(0.7)
                Spacer(minLength: 0)
                Pill(text: g.when, fg: look.onSoft(g.hue), bg: look.soft(g.hue))
            }.frame(maxWidth: .infinity, alignment: .leading)
        }.padding(16).background(look.page)
    }
    private func hero(_ g: Snap.Goal, rows: Int) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack { name(g, 14); Spacer(minLength: 6); Pill(text: g.when, fg: look.onSoft(g.hue), bg: look.soft(g.hue)) }
            HStack(alignment: .firstTextBaseline, spacing: 8) { Money(g.saved, 34, .heavy, look.ink); Text("\(s.t("of", "de")) \(g.target)").jak(12.5, .semi, look.ink3).lineLimit(1).minimumScaleFactor(0.6) }.padding(.top, 4)
            Coins(share: g.ratio, cols: 10, rows: rows).padding(.top, 12)
        }
    }
    private func large(_ g: Snap.Goal) -> some View {
        VStack(spacing: 14) {
            hero(g, rows: 5)
            if let n = s.goals.dropFirst().first { Hair(); line(n) } else { Text(g.month).jak(13, .semi, look.ink2).frame(maxWidth: .infinity, alignment: .leading) }
        }.padding(16).background(look.page)
    }
    private func line(_ g: Snap.Goal) -> some View {
        HStack(spacing: 12) {
            Tile(icon: g.icon, hue: g.hue, side: 42)
            VStack(alignment: .leading, spacing: 6) {
                HStack { Text(g.name).jak(13.5, .bold, look.ink).lineLimit(1); Spacer(minLength: 6); Text(pct(g)).jak(14, .heavy, look.ink) }
                CoinRow(share: g.ratio)
            }
        }
    }
    private var full: some View {
        let g = s.goals[0]
        return VStack(spacing: 16) {
            hero(g, rows: 7)
            HStack(spacing: 10) {
                Icon("pk:sprout", 20, look.brand)
                Text(g.month).jak(13, .bold, look.ink).lineLimit(2).minimumScaleFactor(0.8)
                Spacer(minLength: 4)
                Tap(.open("goal/\(g.id)")) { Text(g.step).jak(13, .bold, .white).padding(.horizontal, 14).padding(.vertical, 10).background(look.mono ? .white.opacity(0.3) : look.band, in: Capsule()) }
            }.padding(.leading, 14).padding(8).background(look.sunk, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
            Spacer(minLength: 0)
            ForEach(s.goals.dropFirst().prefix(2)) { line($0) }
        }.padding(16).background(look.page)
    }
}

/// Gold for what's saved, an empty place for what's missing. The coin being filled shows how far along it is.
struct Coins: View {
    @Environment(\.look) private var look
    var share: Double, cols: Int, rows: Int
    var body: some View {
        Canvas { g, z in
            let gap = 0.22, d = min(z.width / (Double(cols) + gap * Double(cols - 1)), z.height / (Double(rows) + gap * Double(rows - 1)))
            let sx = cols > 1 ? (z.width - d) / Double(cols - 1) : 0, sy = rows > 1 ? (z.height - d) / Double(rows - 1) : 0
            let full = min(1, max(0, share)) * Double(cols * rows)
            for i in 0..<(cols * rows) {
                let r = CGRect(x: Double(i % cols) * sx, y: Double(i / cols) * sy, width: d, height: d), c = Path(ellipseIn: r), k = full - Double(i)
                g.fill(c, with: .color(look.sunk))
                guard k > 0 else { continue }
                var q = g
                if k < 1 { q.clip(to: Path(CGRect(x: r.minX, y: r.maxY - d * max(0.12, k), width: d, height: d))) }
                q.fill(c, with: .color(look.mono ? .white : Look.gold))
                q.stroke(Path(ellipseIn: r.insetBy(dx: d * 0.05, dy: d * 0.05)), with: .color(look.mono ? .white.opacity(0.4) : Look.hex(0xd9a400)), lineWidth: d * 0.09)
                q.stroke(Path { $0.addArc(center: CGPoint(x: r.midX, y: r.midY), radius: d * 0.25, startAngle: .degrees(190), endAngle: .degrees(255), clockwise: false) }, with: .color(.white.opacity(0.8)), style: StrokeStyle(lineWidth: d * 0.09, lineCap: .round))
            }
        }
    }
}
/// Ten small ones in a line.
struct CoinRow: View { var share: Double; var body: some View { Coins(share: share, cols: 12, rows: 1).frame(height: 16) } }
