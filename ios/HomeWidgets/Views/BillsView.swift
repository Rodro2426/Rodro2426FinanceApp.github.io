import SwiftUI

/// 3. Por pagar. A calendar page: the day you have to pay is the biggest thing on it.
struct BillsView: View {
    @Environment(\.look) private var look
    var s: Snap, size: Size
    @Environment(\.touched) private var touched
    /// Without the ones you just said you paid: they go away at once, and the app counts them when it opens.
    private var b: Snap.Bills { var b = s.bills; b.rows.removeAll { $0.canPay && touched.paid.contains($0.id) }; return b }

    var body: some View {
        if b.rows.isEmpty {
            VStack(alignment: .leading, spacing: 4) {
                Icon("pk:check", 26, look.brand).frame(width: 44, height: 44).background(look.brandTint, in: Circle())
                Spacer(minLength: 0)
                Text(b.count > 0 ? s.t("All paid", "Todo pagado") : s.t("No bills yet", "Aún no hay gastos fijos")).jak(17, .heavy, look.ink)
                Text(b.count > 0 ? s.t("Nothing left this month.", "No queda nada este mes.") : s.t("Add one and it shows here.", "Agrega una y aparece aquí.")).jak(12, .medium, look.ink3).lineLimit(2)
            }.padding(16).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading).background(look.page)
        } else {
            switch size {
            case .small: small
            case .medium: medium
            case .large: large
            case .full: full
            }
        }
    }

    private var small: some View { leaf(16) }
    /// The page torn off the calendar for the next one.
    private func leaf(_ x: CGFloat) -> some View {
        let n = b.rows[0]
        return VStack(spacing: 0) {
            HStack { Text(n.weekday.prefix(1).uppercased() + n.weekday.dropFirst()).jak(12.5, .bold, .white).lineLimit(1); Spacer(minLength: 4); Text(n.when).jak(12.5, .bold, .white).lineLimit(1).minimumScaleFactor(0.7) }
                .padding(.horizontal, x).frame(height: 36).frame(maxWidth: .infinity).background(look.mono ? .white.opacity(0.2) : n.late ? Look.hex(0xd4301a) : look.band)
            VStack(alignment: .leading, spacing: 0) {
                HStack(alignment: .firstTextBaseline, spacing: 7) { Text(n.day).jak(56, .heavy, look.ink); Text(n.month).jak(15, .bold, look.ink3) }.frame(height: 58)
                Spacer(minLength: 0)
                Text(n.name).jak(13, .semi, look.ink2).lineLimit(1).minimumScaleFactor(0.8)
                Money(n.amt, 19, .heavy, look.ink)
            }.padding(.horizontal, x).padding(.bottom, x == 16 ? 14 : 10).padding(.top, 2).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        }.background(look.page)
    }

    private var medium: some View {
        HStack(spacing: 0) {
            leaf(13).background(look.sunk).clipShape(RoundedRectangle(cornerRadius: 19, style: .continuous)).frame(width: 146).padding(.vertical, 10).padding(.leading, 10)
            VStack(alignment: .leading, spacing: 0) {
                Text(s.t("Then", "Después")).jak(12, .bold, look.ink3).frame(height: 22)
                ForEach(Array(b.rows.dropFirst().prefix(3))) { r in
                    HStack(spacing: 10) {
                        Text(r.day).jak(17, .heavy, look.onSoft(r.hue)).frame(width: 34, height: 32).background(look.soft(r.hue), in: RoundedRectangle(cornerRadius: 11, style: .continuous))
                        VStack(alignment: .leading, spacing: 0) {
                            Text(r.name).jak(12.5, .semi, look.ink).lineLimit(1).minimumScaleFactor(0.8)
                            Money(r.amt, 12.5, .bold, look.ink3)
                        }
                    }.frame(maxHeight: .infinity)
                }
                if b.rows.count == 1 { Text(s.t("Nothing else this month.", "Nada más este mes.")).jak(12.5, .medium, look.ink3).frame(maxHeight: .infinity) }
            }.padding(.leading, 14).padding(.trailing, 14).padding(.vertical, 14).frame(maxWidth: .infinity, alignment: .leading)
        }.background(look.page)
    }

    private var top: some View {
        VStack(alignment: .leading, spacing: 0) {
            Head(title: s.t("Left to pay", "Por pagar"), right: s.t("\(b.paidCount) of \(b.count) paid", "\(b.paidCount) de \(b.count) pagados"))
            Money(b.left, 36, .heavy, look.ink)
            Level(share: b.paid, fill: look.brand, track: look.sunk, h: 7).padding(.top, 8)
        }
    }

    private func rows(_ n: Int) -> some View {
        VStack(spacing: 0) {
            ForEach(Array(b.rows.prefix(n).enumerated()), id: \.element.id) { i, r in
                if i > 0 { Hair().padding(.leading, 50) }
                HStack(spacing: 12) {
                    VStack(spacing: -1) { Text(r.day).jak(17, .heavy, look.onSoft(r.hue)); Text(r.weekday).jak(10.5, .bold, look.onSoft(r.hue)) }
                        .frame(width: 38, height: 40).background(look.soft(r.hue), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                    VStack(alignment: .leading, spacing: 1) {
                        Text(r.name).jak(14, .bold, look.ink).lineLimit(1)
                        Text(r.auto ? s.t("\(r.when) · on its own", "\(r.when) · se paga solo") : r.when).jak(12, .semi, r.late ? look.red : look.ink3).lineLimit(1).minimumScaleFactor(0.8)
                    }
                    Spacer(minLength: 6)
                    Money(r.amt, 14.5, .heavy, look.ink)
                    if r.canPay {
                        Tap(.paid(r.id)) { Icon("pk:check", 15, look.brand).frame(width: 32, height: 32).background(look.brandTint, in: Circle()) }
                    } else { Icon("pk:swap", 15, look.ink3).frame(width: 32, height: 32).overlay { Circle().strokeBorder(look.line, lineWidth: 1.5) } }
                }.frame(maxHeight: .infinity)
            }
        }
    }

    private var large: some View { VStack(spacing: 10) { top; rows(4) }.padding(16).background(look.page) }

    private var full: some View {
        VStack(spacing: 12) {
            top
            VStack(spacing: 4) {
                HStack(spacing: 0) { ForEach(Array((s.lang == "es" ? ["L", "M", "M", "J", "V", "S", "D"] : ["M", "T", "W", "T", "F", "S", "S"]).enumerated()), id: \.offset) { Text($1).jak(11, .bold, look.ink3).frame(maxWidth: .infinity) } }
                let m = b.month, weeks = (m.first + m.days + 6) / 7
                ForEach(0..<weeks, id: \.self) { w in
                    HStack(spacing: 0) {
                        ForEach(0..<7, id: \.self) { i in
                            let d = w * 7 + i - m.first + 1
                            cell(d >= 1 && d <= m.days ? d : 0, m).frame(maxWidth: .infinity)
                        }
                    }.frame(height: 31)
                }
            }.padding(10).background(look.sunk, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
            rows(4)
        }.padding(16).background(look.page)
    }

    @ViewBuilder private func cell(_ d: Int, _ m: Snap.Month) -> some View {
        if d == 0 { Color.clear } else {
            let k = m.marks.first { $0.day == d }
            ZStack {
                if d == m.today { Circle().fill(look.mono ? .white.opacity(0.3) : look.band) }
                else if let k, !k.paid { Circle().fill(k.pay ? AnyShapeStyle(look.mono ? .white.opacity(0.3) : Look.gold) : AnyShapeStyle(look.vivid(k.hue))) }
                Text("\(d)").jak(12.5, k != nil || d == m.today ? .heavy : .semi, d == m.today ? .white : k.map { $0.paid ? look.ink3 : $0.pay ? (look.mono ? .white : Look.hex(0x3d3100)) : look.onVivid($0.hue) } ?? (d < m.today ? look.ink3 : look.ink))
                    .strikethrough(k?.paid == true, color: look.ink3)
            }.frame(width: 29, height: 29)
        }
    }
}
