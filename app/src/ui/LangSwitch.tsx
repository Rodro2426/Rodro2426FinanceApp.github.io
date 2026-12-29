// The language button on the welcome screen's band: it shows the other language (the same choice is in Profile).
import { getLang, setLang, type Lang } from '../lib/i18n';

export function LangSwitch() {
  const other: Lang = getLang() === 'es' ? 'en' : 'es';
  return <button onClick={() => setLang(other)} className="wl-round" translate="no" aria-label={other === 'es' ? 'Español' : 'English'}>{other.toUpperCase()}</button>;
}
