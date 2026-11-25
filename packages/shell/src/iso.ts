import { useMemo } from "react";
import { useCulture } from "./i18n.tsx";

/** One suggestion of a field: what is stored (`value`) and what the user reads (`label`). */
export interface Suggestion {
  readonly value: string;
  readonly label: string;
}

/** ISO 3166-1 alpha-2 country codes. */
const countryCodes =
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(
    " ",
  );

/** ISO 639-1 language codes. */
const languageCodes =
  "aa ab ae af ak am an ar as av ay az ba be bg bh bi bm bn bo br bs ca ce ch co cr cs cu cv cy da de dv dz ee el en eo es et eu fa ff fi fj fo fr fy ga gd gl gn gu gv ha he hi ho hr ht hu hy hz ia id ie ig ii ik io is it iu ja jv ka kg ki kj kk kl km kn ko kr ks ku kv kw ky la lb lg li ln lo lt lu lv mg mh mi mk ml mn mr ms mt my na nb nd ne ng nl nn no nr nv ny oc oj om or os pa pi pl ps pt qu rm rn ro ru rw sa sc sd se sg si sk sl sm sn so sq sr ss st su sv sw ta te tg th ti tk tl tn to tr ts tt tw ty ug uk ur uz ve vi vo wa wo xh yi yo za zh zu".split(
    " ",
  );

/** ISO 4217 codes, for a browser that cannot list them (`Intl.supportedValuesOf`). */
const fallbackCurrencyCodes =
  "AUD BGN BRL CAD CHF CNY CZK DKK EUR GBP HKD HUF IDR ILS INR ISK JPY KRW MXN MYR NOK NZD PHP PLN RON SEK SGD THB TRY UAH USD ZAR".split(
    " ",
  );

function named(
  codes: readonly string[],
  culture: string,
  type: "region" | "language" | "currency",
): readonly Suggestion[] {
  let names: Intl.DisplayNames | undefined;
  try {
    names = new Intl.DisplayNames([culture], { type });
  } catch {
    names = undefined;
  }
  return codes
    .map((code) => {
      let label: string | undefined;
      try {
        label = names?.of(code);
      } catch {
        label = undefined;
      }
      return { value: code, label: label === undefined || label === code ? code : label };
    })
    .sort((a, b) => a.label.localeCompare(b.label, culture));
}

/** The countries, currencies and languages as suggestions in the language of the user: the code is what is stored, the name what is read. The fields stay free text, so a code that is not in the list is still sent and judged by the backend. */
export function useIsoSuggestions(): {
  readonly countries: readonly Suggestion[];
  readonly currencies: readonly Suggestion[];
  readonly languages: readonly Suggestion[];
} {
  const culture = useCulture();
  return useMemo(() => {
    const supported = (Intl as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf;
    const currencyCodes = supported === undefined ? fallbackCurrencyCodes : supported("currency");
    return {
      countries: named(countryCodes, culture, "region"),
      currencies: named(currencyCodes, culture, "currency"),
      languages: named(languageCodes, culture, "language"),
    };
  }, [culture]);
}
