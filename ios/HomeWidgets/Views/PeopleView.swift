import SwiftUI

/// 8. Con amigos. Two sides of the same bar: what comes back to you and what you owe.
struct PeopleView: View {
    @Environment(\.look) private var look
    var s: Snap, size: Size
    private var p: Snap.People { s.people }

    var body: some View {
        if p.rows.isEmpty {
            VStack(alignment: .leading, spacing: 4) {
                Icon("pk:people", 26, look.brand).frame(width: 44, height: 44).background(look.brandTint, in: Circle())
                Spacer(minLength: 0)
                Text(s.t("All even", "Todos a mano")).jak(17, .heavy, look.ink)
                Text(s.t("Nobody owes anybody.", "Nadie le debe a nadie.")).jak(12, .medium, look.ink3).lineLimit(2)
            }.padding(16).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading).background(look.page)
        } else {
            switch size {
            case .small: small
            case .medium: medium
            case .large: list(5, full: false)
            case .full: list(6, full: true)
            }
        }
    }

    private func face(_ r: Snap.Person, _ d: CGFloat) -> some View {
        Text(String(r.name.prefix(1)).uppercased()).jak(d * 0.42, .heavy, look.onVivid(r.hue)).frame(width: d, height: d).background(look.vivid(r.hue), in: Circle())
    }

    private var small: some View {
        let mine = p.share >= 0.5, who = p.rows.filter { $0.mine == mine }
        return VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: -11) { ForEach(who.prefix(4)) { r in face(r, 40).overlay { Circle().strokeBorder(look.mono ? .clear : look.page, lineWidth: 2.5) }.padding(-1) } }.padding(.leading, 1)
            Spacer(minLength: 0)
            Text(mine ? s.t("Owed to you", "Te deben") : s.t("You owe", "Debes")).jak(13, .bold, look.ink3)
            Money(mine ? p.owed : p.owe, 29, .heavy, mine ? look.brand : look.ink)
            Text(who.count == 1 ? who[0].name : s.t("\(who.count) people", "\(who.count) personas")).jak(12, .semi, look.ink3).lineLimit(1)
        }.padding(16).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading).background(look.page)
    }

    private var medium: some View {
        HStack(spacing: 7) {
            half(true)
            half(false)
        }.padding(9).background(look.page)
    }
    private func half(_ mine: Bool) -> some View {
        let who = p.rows.filter { $0.mine == mine }, fg: Color = mine ? .white : look.ink
        return VStack(alignment: .leading, spacing: 0) {
            Text(mine ? s.t("Owed to you", "Te deben") : s.t("You owe", "Debes")).jak(13, .bold, mine ? .white : look.ink2)
            Money(mine ? p.owed : p.owe, 25, .heavy, fg)
            Spacer(minLength: 0)
            if who.isEmpty { Text(s.t("Nobody", "Nadie")).jak(12.5, .semi, fg.opacity(0.8)) } else {
                HStack(spacing: 8) {
                    HStack(spacing: -9) { ForEach(who.prefix(3)) { face($0, 32) } }
                    Text(who.count == 1 ? who[0].name : who.count > 3 ? "+\(who.count - 3)" : "").jak(12, .bold, fg).lineLimit(1).minimumScaleFactor(0.7)
                }
            }
        }.padding(14).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            .background(mine ? (look.mono ? .white.opacity(0.24) : look.band) : look.sunk, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
    }

    private func list(_ n: Int, full: Bool) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .bottom) {
                VStack(alignment: .leading, spacing: 0) { Text(s.t("Owed to you", "Te deben")).jak(13, .bold, look.brand); Money(p.owed, 28, .heavy, look.brand) }
                Spacer(minLength: 10)
                VStack(alignment: .trailing, spacing: 0) { Text(s.t("You owe", "Debes")).jak(13, .bold, look.ink2); Money(p.owe, 28, .heavy, look.ink) }
            }
            GeometryReader { g in
                HStack(spacing: 4) {
                    Capsule().fill(look.mono ? .white : look.brand).frame(width: max(10, (g.size.width - 4) * min(0.97, max(0.03, p.share))))
                    Capsule().fill(look.ink3.opacity(0.4))
                }
            }.frame(height: 12).padding(.top, 8).padding(.bottom, full ? 14 : 8)
            VStack(spacing: 0) {
                ForEach(Array(p.rows.prefix(n).enumerated()), id: \.element.id) { i, r in
                    if i > 0 { Hair().padding(.leading, 50) }
                    HStack(spacing: 12) {
                        face(r, 38)
                        VStack(alignment: .leading, spacing: 1) { Text(r.name).jak(14, .bold, look.ink).lineLimit(1); Text(r.note).jak(12, .semi, look.ink3).lineLimit(1).minimumScaleFactor(0.8) }
                        Spacer(minLength: 6)
                        VStack(alignment: .trailing, spacing: 1) { Money(r.amt, 15, .heavy, r.mine ? look.brand : look.ink); Text(r.mine ? s.t("owes you", "te debe") : s.t("you owe", "le debes")).jak(11.5, .semi, look.ink3) }
                    }.frame(maxHeight: full ? 74 : 66)
                }
            }.frame(maxHeight: .infinity, alignment: .top)
            if full {
                HStack(spacing: 8) {
                    Tap(.open("friends")) { button("pk:swap", s.t("Settle up", "Saldar"), .white, look.mono ? .white.opacity(0.3) : look.band) }
                    Tap(.open("friends")) { button("pk:receipt", s.t("Split a bill", "Dividir una cuenta"), look.brand, look.brandTint) }
                }
            }
        }.padding(16).background(look.page)
    }
    private func button(_ icon: String, _ text: String, _ fg: Color, _ bg: Color) -> some View {
        HStack(spacing: 7) { Icon(icon, 18, fg); Text(text).jak(13.5, .bold, fg).lineLimit(1).minimumScaleFactor(0.8) }.frame(maxWidth: .infinity).frame(height: 46).background(bg, in: Capsule())
    }
}
