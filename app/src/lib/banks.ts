// Colombian banks and wallets, found by the account's name, so its badge wears the bank's own colour.
// Only colours, never logos. An account with its own photo keeps the photo.
const BANKS: [RegExp, string, string][] = [
  [/bancolombia/i, '#FDDA24', '#2C2A29'],
  [/nequi/i, '#200020', '#FF2C7D'],
  [/daviplata/i, '#E30613', '#FFFFFF'],
  [/davivienda/i, '#ED1C27', '#FFFFFF'],
  [/\bnu\b|nubank|cajita/i, '#820AD1', '#FFFFFF'],
  [/bogot[aá]/i, '#00377B', '#FFFFFF'],
  [/bbva/i, '#004481', '#FFFFFF'],
  [/popular/i, '#00843D', '#FFFFFF'],
  [/agrario/i, '#009640', '#FFFFFF'],
  [/occidente/i, '#0055A5', '#FFFFFF'],
  [/av ?villas/i, '#0047BB', '#FFFFFF'],
  [/caja social/i, '#00539B', '#FFFFFF'],
  [/colpatria|scotia/i, '#EC111A', '#FFFFFF'],
  [/ita[uú]/i, '#EC7000', '#FFFFFF'],
  [/falabella/i, '#43B02A', '#FFFFFF'],
  [/lulo/i, '#DAFF01', '#0B1E26'],
  [/rappi/i, '#FF441F', '#FFFFFF'],
  [/ual[aá]/i, '#3E6BFD', '#FFFFFF'],
  [/mercado ?pago/i, '#00B1EA', '#FFFFFF'],
  [/paypal/i, '#003087', '#FFFFFF'],
];

/** The bank's badge colours for an account name, or null when it isn't a bank we know. */
export function bankLook(name: string): { bg: string; fg: string } | null {
  const hit = BANKS.find(([re]) => re.test(name));
  return hit ? { bg: hit[1], fg: hit[2] } : null;
}
