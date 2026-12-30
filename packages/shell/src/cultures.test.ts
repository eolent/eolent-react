import { describe, expect, it } from "vitest";
import { chooseCulture, negotiateCulture, supportedCultures } from "./cultures.ts";
import { loadShellMessages, shellMessages, shellMessagesCs } from "./translator.ts";

describe("the supported cultures", () => {
  it("are the twelve languages of the hub's list, English first, each with a name in its own language", () => {
    expect(supportedCultures.map((c) => c.code)).toEqual([
      "en",
      "cs",
      "de",
      "es",
      "fr",
      "it",
      "pt-BR",
      "pl",
      "nl",
      "sk",
      "ja",
      "zh-Hans",
    ]);
    for (const culture of supportedCultures) {
      expect(culture.endonym.length).toBeGreaterThan(0);
      expect(Intl.getCanonicalLocales(culture.code)).toEqual([culture.code]);
    }
    expect(supportedCultures.some((c) => c.code.startsWith("ru"))).toBe(false);
  });
});

describe("negotiating a browser language with the list", () => {
  it.each([
    ["cs", "cs"],
    ["cs-CZ", "cs"],
    ["de-AT", "de"],
    ["DE-de", "de"],
    ["pt", "pt-BR"],
    ["pt-PT", "pt-BR"],
    ["pt-BR", "pt-BR"],
    ["zh", "zh-Hans"],
    ["zh-CN", "zh-Hans"],
    ["zh-SG", "zh-Hans"],
    ["zh-Hans", "zh-Hans"],
    ["zh-Hans-CN", "zh-Hans"],
    ["ja-JP", "ja"],
    ["en-GB", "en"],
  ])("%s is %s", (tag, expected) => {
    expect(negotiateCulture(tag)).toBe(expected);
  });

  it.each(["zh-TW", "zh-HK", "zh-Hant", "zh-Hant-TW", "ru", "ru-RU", "sv", "xx", "not a tag", ""])(
    "%s is not on the list",
    (tag) => {
      expect(negotiateCulture(tag)).toBeUndefined();
    },
  );

  it("chooses the stored language first, then the first browser language on the list, then English", () => {
    expect(chooseCulture("de", ["cs"])).toBe("de");
    expect(chooseCulture("cs-CZ", ["de"])).toBe("cs");
    expect(chooseCulture("ru", ["pl-PL", "de"])).toBe("pl");
    expect(chooseCulture(null, ["ru", "zh-TW", "es-MX", "de"])).toBe("es");
    expect(chooseCulture(undefined, ["zh-TW"])).toBe("en");
    expect(chooseCulture(null, [])).toBe("en");
    expect(chooseCulture(null, ["sv"], "cs")).toBe("cs");
  });
});

describe("the shell's own texts of a culture", () => {
  it("are English for English, Czech over English for Czech, and the language's own texts over English for the others", async () => {
    expect(await loadShellMessages("en")).toEqual(shellMessages);
    const czech = await loadShellMessages("cs-CZ");
    expect(czech["shell.session.signIn"]).toBe(shellMessagesCs["shell.session.signIn"]);
    expect(czech["shell.loading"]).toBe(shellMessagesCs["shell.loading"]);
    expect(Object.keys(czech).sort()).toEqual(Object.keys(shellMessages).sort());
    const german = await loadShellMessages("de");
    expect(Object.keys(german).sort()).toEqual(Object.keys(shellMessages).sort());
    expect(german["shell.session.signIn"]).not.toBe(shellMessages["shell.session.signIn"]);
    // A language of the list that has a region: the language's file and then the region's, so `pt-BR` finds its own file.
    expect((await loadShellMessages("pt-BR"))["shell.session.signIn"]).not.toBe(
      shellMessages["shell.session.signIn"],
    );
    // A language the kit does not offer shows English.
    expect(await loadShellMessages("sv")).toEqual(shellMessages);
  });

  it("have the language label in English and Czech", () => {
    expect(shellMessages["shell.language.label"]).toBe("Language");
    expect(shellMessagesCs["shell.language.label"]).toBe("Jazyk");
  });
});
