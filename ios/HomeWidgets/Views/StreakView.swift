import SwiftUI

/// 12. Tu racha. The Calendar's stamp: full of ink when today is marked, empty while it waits for today's.
struct StreakView: View {
    @Environment(\.look) private var look
    @Environment(\.touched) private var touched
    var s: Snap, size: Size
    private var r: Snap.Streak { s.streak }
    private var on: Bool { r.isMarked(s.date, touched.days) }
    private var n: Int { r.now(s.date, touched.days) }
    private var best: Int { max(r.best, n) }
    private var word: String { n == 1 ? s.t("DAY", "DÍA") : s.t("DAYS", "DÍAS") }
    private var title: String { n == 0 ? s.t("Start your streak", "Empieza tu racha") : n == 1 ? s.t("1 day in a row", "1 día seguido") : s.t("\(n) days in a row", "\(n) días seguidos") }
    /// What comes next: the stamp of 7, 30 or 100 days, or the best so far.
    private var next: String {
        guard let g = r.goals.first(where: { $0 > n }) else { return s.t("Your best: \(best) days", "Tu mejor racha: \(best) días") }
        let left = g - n
        return left == 1 ? s.t("1 more day to reach \(g)", "1 día más y llegas a \(g)") : s.t("\(left) more days to reach \(g)", "\(left) días más y llegas a \(g)")
    }

    var body: some View {
        switch size {
        case .small: small
        case .medium: medium
        case .large: tall(full: false)
        case .full: tall(full: true)
        }
    }

    private var small: some View {
        VStack(spacing: 0) {
            Seal(text: "\(n)", word: word, on: on).frame(width: 116, height: 116).frame(maxHeight: .infinity)
            Text(on ? s.t("Today is in", "Hoy ya está") : n == 0 ? s.t("Start today", "Empieza hoy") : s.t("Today is missing", "Falta marcar hoy")).jak(13, .bold, look.stampText).lineLimit(1).minimumScaleFactor(0.8)
        }.padding(.top, 9).padding(.bottom, 13).padding(.horizontal, 12).frame(maxWidth: .infinity, maxHeight: .infinity).background(look.stampTint)
    }

    private var medium: some View {
        HStack(spacing: 0) {
            Seal(text: "\(n)", word: word, on: on).frame(width: 116, height: 116).frame(width: 142).frame(maxHeight: .infinity).background(look.stampTint)
            VStack(alignment: .leading, spacing: 0) {
                Text(title).jak(18, .heavy, look.ink).lineLimit(1).minimumScaleFactor(0.7)
                Spacer(minLength: 6)
                week
                Spacer(minLength: 6)
                if on { Text(next).jak(12.5, .semi, look.ink3).lineLimit(1).minimumScaleFactor(0.75).frame(height: 34) } else { mark(plain: look.sunk) }
            }.padding(14)
        }.background(look.page)
    }

    /// The last seven days, today at the end. Marked days in a row are one ribbon.
    private var week: some View {
        let on = r.week.map { r.isMarked($0.date, touched.days) }
        return VStack(spacing: 4) {
            HStack(spacing: 0) { ForEach(Array(r.week.enumerated()), id: \.offset) { i, d in Text(d.day).jak(11, i == 6 ? .heavy : .semi, i == 6 ? look.ink : look.ink3).frame(maxWidth: .infinity) } }
            HStack(spacing: 0) {
                ForEach(Array(r.week.enumerated()), id: \.offset) { i, _ in
                    Ribbon(on: on[i], from: i > 0 && on[i - 1], to: i < 6 && on[i + 1], today: i == 6, h: 27) { if on[i] { Icon("pk:check", 13, look.stampInk) } }
                }
            }
        }
    }

    /// The two ways to mark today, right from the widget.
    private func mark(plain: Color) -> some View {
        HStack(spacing: 8) {
            if r.zero { Tap(.zero) { button("pk:check", s.t("Spent nothing", "No gasté hoy"), look.mono ? .white.opacity(0.3) : look.stamp, look.stampInk) } }
            Tap(.open("add")) { button("pk:plus", s.t("Expense", "Gasto"), r.zero ? plain : look.mono ? .white.opacity(0.3) : look.stamp, r.zero ? look.ink : look.stampInk) }.frame(maxWidth: r.zero ? 82 : .infinity)
        }.frame(height: 34)
    }
    private func button(_ icon: String, _ text: String, _ bg: Color, _ fg: Color) -> some View {
        HStack(spacing: 5) { Icon(icon, 14, fg); Text(text).jak(12, .bold, fg).lineLimit(1).minimumScaleFactor(0.75) }.padding(.horizontal, 8).frame(maxWidth: .infinity, maxHeight: .infinity).background(bg, in: Capsule())
    }

    private func tall(full: Bool) -> some View {
        VStack(spacing: 0) {
            HStack(spacing: 16) {
                Seal(text: "\(n)", word: word, on: on).frame(width: full ? 112 : 98, height: full ? 112 : 98)
                VStack(alignment: .leading, spacing: 3) {
                    Text(title).jak(full ? 22 : 20, .heavy, look.ink).lineLimit(1).minimumScaleFactor(0.65)
                    Text(on ? next : n == 0 ? s.t("Note what you spend each day.", "Anota cada día lo que gastas.") : s.t("Today is missing", "Falta marcar hoy")).jak(12.5, .semi, look.stampText).lineLimit(1).minimumScaleFactor(0.7)
                    if !on { mark(plain: look.page).padding(.top, 7) }
                }.frame(maxWidth: .infinity, alignment: .leading)
            }.padding(.horizontal, 16).padding(.vertical, full ? 16 : 12).background(look.stampTint)
            VStack(spacing: full ? 14 : 0) {
                month(full: full)
                if full { Hair(); goals }
            }.padding(.horizontal, 16).padding(.top, 14).padding(.bottom, full ? 16 : 12).frame(maxHeight: .infinity)
        }.background(look.page)
    }

    private func month(full: Bool) -> some View {
        let m = r.month, weeks = (m.first + m.days + 6) / 7
        let on = (0...(m.days + 1)).map { d in d >= 1 && d <= m.today && r.isMarked(m.key + (d < 10 ? "-0\(d)" : "-\(d)"), touched.days) }
        return VStack(spacing: full ? 5 : 3) {
            if full { Head(title: m.name, right: s.t("\(on.filter { $0 }.count) of \(m.today) days marked", "\(on.filter { $0 }.count) de \(m.today) días marcados")).padding(.bottom, 4) }
            HStack(spacing: 0) { ForEach(Array((s.lang == "es" ? ["L", "M", "M", "J", "V", "S", "D"] : ["M", "T", "W", "T", "F", "S", "S"]).enumerated()), id: \.offset) { Text($1).jak(11, .bold, look.ink3).frame(maxWidth: .infinity) } }
            ForEach(0..<weeks, id: \.self) { w in
                HStack(spacing: 0) {
                    ForEach(0..<7, id: \.self) { i in
                        let d = w * 7 + i - m.first + 1, real = d >= 1 && d <= m.days
                        Ribbon(on: real && on[d], from: real && i > 0 && on[d - 1], to: real && i < 6 && on[d + 1], today: real && d == m.today, h: full ? 30 : 27) {
                            if real { Text("\(d)").jak(12.5, on[d] || d == m.today ? .heavy : .semi, on[d] ? look.stampInk : d == m.today ? look.stampText : look.ink3) }
                        }
                    }
                }.frame(maxHeight: .infinity)
            }
        }
    }

    /// The stamps worth keeping: a week, a month, a hundred days. Once earned they stay, even if the streak breaks.
    private var goals: some View {
        HStack(spacing: 0) {
            ForEach(r.goals, id: \.self) { g in
                VStack(spacing: 7) {
                    Seal(text: "\(g)", word: nil, on: best >= g).frame(width: 62, height: 62)
                    Text(best >= g ? s.t("Yours", "Ya es tuyo") : n > 0 && r.goals.first(where: { best < $0 }) == g ? s.t("\(g - n) to go", g - n == 1 ? "Falta 1" : "Faltan \(g - n)") : s.t("\(g) days", "\(g) días")).jak(12, .bold, best >= g ? look.stampText : look.ink3).lineLimit(1).minimumScaleFactor(0.8)
                }.frame(maxWidth: .infinity)
            }
        }
    }
}

/// The app's rubber stamp (ui/Streak.tsx): a serrated edge, a ring and the number, a little turned.
struct Seal: View {
    @Environment(\.look) private var look
    var text: String, word: String?, on: Bool
    var body: some View {
        GeometryReader { g in
            let d = min(g.size.width, g.size.height), fg = on ? look.stampInk : look.stampText, digits = CGFloat(text.count)
            ZStack {
                if on { Teeth().fill(look.mono ? .white.opacity(0.3) : look.stamp) } else { Teeth().fill(look.mono ? .white.opacity(0.08) : look.page); Teeth().stroke(look.stamp, style: StrokeStyle(lineWidth: max(1.25, d * 0.014), lineJoin: .round)) }
                Circle().strokeBorder(fg.opacity(on ? 0.55 : 0.5), style: StrokeStyle(lineWidth: max(1.25, d * 0.018), lineCap: .round, dash: on ? [] : [d * 0.035, d * 0.05])).padding(d * 0.095)
                VStack(spacing: -d * 0.035) {
                    Text(text).jak(d * (digits > 3 ? 0.24 : digits > 2 ? 0.32 : 0.42), .heavy, fg).lineLimit(1)
                    if let word { Text(word).jak(max(11, d * 0.105), .heavy, fg) }
                }.offset(y: word == nil ? 0 : -d * 0.01)
            }.frame(width: d, height: d).rotationEffect(.degrees(-10)).position(x: g.size.width / 2, y: g.size.height / 2)
        }
    }
}
struct Teeth: Shape {
    func path(in r: CGRect) -> Path {
        var p = Path(); let c = CGPoint(x: r.midX, y: r.midY), R = min(r.width, r.height) / 2
        for i in 0..<72 { let a = Double(i) * .pi / 36, k = R * (i % 2 == 0 ? 0.99 : 0.915), q = CGPoint(x: c.x + k * cos(a), y: c.y + k * sin(a)); if i == 0 { p.move(to: q) } else { p.addLine(to: q) } }
        p.closeSubpath(); return p
    }
}

/// One day of a ribbon: round where the run starts and ends, straight where it goes on. Today, still to mark, is a dashed ring.
struct Ribbon<Content: View>: View {
    @Environment(\.look) private var look
    var on: Bool, from: Bool, to: Bool, today: Bool, h: CGFloat
    @ViewBuilder var content: Content
    var body: some View {
        ZStack {
            if on {
                // One shape per day, so see-through colours don't add up.
                GeometryReader { g in
                    let x0 = from ? 0 : (g.size.width - h) / 2, x1 = to ? g.size.width : (g.size.width + h) / 2, a = from ? 0 : h / 2, b = to ? 0 : h / 2
                    UnevenRoundedRectangle(topLeadingRadius: a, bottomLeadingRadius: a, bottomTrailingRadius: b, topTrailingRadius: b).fill(look.mono ? .white.opacity(0.3) : look.stamp).frame(width: x1 - x0, height: h).offset(x: x0)
                }
            } else if today { Circle().strokeBorder(look.stamp, style: StrokeStyle(lineWidth: 1.75, lineCap: .round, dash: [3, 4])).frame(width: h, height: h) }
            content
        }.frame(maxWidth: .infinity).frame(height: h)
    }
}
