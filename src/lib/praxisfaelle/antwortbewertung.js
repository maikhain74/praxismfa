export function pruefeTeilpunkte(aufgabe) {
  const gewichte = aufgabe.punkteProOption;

  if (gewichte === undefined) {
    return null;
  }

  if (
    aufgabe.typ !== "multiple-choice" ||
    !gewichte ||
    typeof gewichte !== "object" ||
    Array.isArray(gewichte)
  ) {
    return "Ungültige Teilpunktkonfiguration.";
  }

  const ids = aufgabe.optionen.map(option => option?.id);

  if (
    Object.keys(gewichte).length !== ids.length ||
    !ids.every(id => Object.hasOwn(gewichte, id))
  ) {
    return "Teilpunkte müssen für alle Optionen definiert sein.";
  }

  const werte = ids.map(id => gewichte[id]);

  if (
    werte.some(
      wert =>
        !Number.isFinite(wert) ||
        wert <= 0 ||
        !Number.isInteger(wert * 2)
    )
  ) {
    return "Teilpunkte müssen positive ganze oder halbe Punkte sein.";
  }

  const summe = werte.reduce(
    (gesamt, wert) => gesamt + wert,
    0
  );

  if (summe !== aufgabe.maxPunkte) {
    return "Teilpunkte stimmen nicht mit der Maximalpunktzahl überein.";
  }

  return null;
}

export function istGruppenaufgabe(aufgabe) {
  return ["zuordnung", "richtig-falsch"].includes(aufgabe.typ);
}

export function pruefeGruppenaufgabe(aufgabe) {
  if (!istGruppenaufgabe(aufgabe)) return null;

  if (!Array.isArray(aufgabe.gruppen) || !aufgabe.gruppen.length) {
    return "Antwortgruppen fehlen.";
  }

  if (
    !Array.isArray(aufgabe.optionen) ||
    !Array.isArray(aufgabe.richtigeAntworten)
  ) {
    return "Ungültige Gruppenoptionen.";
  }

  const ids = new Set();
  let summe = 0;

  for (const gruppe of aufgabe.gruppen) {
    if (
      !gruppe ||
      typeof gruppe.id !== "string" ||
      !gruppe.id.trim() ||
      ids.has(gruppe.id) ||
      typeof gruppe.titel !== "string" ||
      !gruppe.titel.trim() ||
      !Number.isFinite(gruppe.punkte) ||
      gruppe.punkte <= 0 ||
      !Number.isInteger(gruppe.punkte * 2)
    ) {
      return "Ungültige Antwortgruppe.";
    }

    ids.add(gruppe.id);
    summe += gruppe.punkte;

    const optionen = aufgabe.optionen.filter(
      option => option?.gruppeId === gruppe.id
    );

    if (
      optionen.length < 2 ||
      (aufgabe.typ === "richtig-falsch" && optionen.length !== 2)
    ) {
      return "Ungültige Anzahl an Gruppenoptionen.";
    }

    const richtige = optionen.filter(
      option => aufgabe.richtigeAntworten.includes(option.id)
    );

    if (richtige.length !== 1) {
      return "Jede Gruppe benötigt genau eine richtige Antwort.";
    }
  }

  if (
    aufgabe.optionen.some(
      option => !ids.has(option?.gruppeId)
    )
  ) {
    return "Antwortoption ohne gültige Gruppe.";
  }

  if (summe !== aufgabe.maxPunkte) {
    return "Gruppenpunkte entsprechen nicht der Maximalpunktzahl.";
  }

  return null;
}

export function bewerteAntwort(aufgabe, ausgewaehlteAntworten) {
  if (!aufgabe || typeof aufgabe !== "object") {
    throw new Error("Ungültige Aufgabe.");
  }

  if (
    !["single-choice", "multiple-choice",
      "zuordnung", "richtig-falsch"].includes(aufgabe.typ)
  ) {
    throw new Error("Nicht unterstützter Aufgabentyp.");
  }

  if (
    !Number.isFinite(aufgabe.maxPunkte) ||
    aufgabe.maxPunkte <= 0 ||
    typeof aufgabe.sicherheitskritisch !== "boolean"
  ) {
    throw new Error("Ungültige Bewertungsdaten.");
  }

  if (
    !Array.isArray(aufgabe.optionen) ||
    aufgabe.optionen.length < 2 ||
    !Array.isArray(aufgabe.richtigeAntworten) ||
    aufgabe.richtigeAntworten.length === 0
  ) {
    throw new Error("Ungültige Antwortkonfiguration.");
  }

  const optionenIds = aufgabe.optionen.map(option => option?.id);

  if (
    optionenIds.some(id => typeof id !== "string" || !id.trim()) ||
    new Set(optionenIds).size !== optionenIds.length ||
    aufgabe.richtigeAntworten.some(
      id => !optionenIds.includes(id)
    ) ||
    new Set(aufgabe.richtigeAntworten).size !==
      aufgabe.richtigeAntworten.length
  ) {
    throw new Error("Ungültige Antwortkennungen.");
  }

  if (
    aufgabe.typ === "single-choice" &&
    aufgabe.richtigeAntworten.length !== 1
  ) {
    throw new Error("Single-Choice benötigt genau eine Lösung.");
  }

  if (
    aufgabe.typ === "multiple-choice" &&
    aufgabe.richtigeAntworten.length < 2
  ) {
    throw new Error(
      "Multiple-Choice benötigt mindestens zwei Lösungen."
    );
  }

  if (
    !Array.isArray(ausgewaehlteAntworten) ||
    ausgewaehlteAntworten.length === 0 ||
    ausgewaehlteAntworten.some(
      id => typeof id !== "string" || !optionenIds.includes(id)
    ) ||
    new Set(ausgewaehlteAntworten).size !==
      ausgewaehlteAntworten.length
  ) {
    throw new Error("Ungültige Antwortauswahl.");
  }

  if (
    aufgabe.typ === "single-choice" &&
    ausgewaehlteAntworten.length !== 1
  ) {
    throw new Error("Bei Single-Choice ist genau eine Antwort erlaubt.");
  }

  const gruppenfehler = pruefeGruppenaufgabe(aufgabe);

  if (gruppenfehler) {
    throw new Error(gruppenfehler);
  }

  if (istGruppenaufgabe(aufgabe)) {
    for (const gruppe of aufgabe.gruppen) {
      const anzahl = aufgabe.optionen.filter(
        option =>
          option.gruppeId === gruppe.id &&
          ausgewaehlteAntworten.includes(option.id)
      ).length;

      if (anzahl !== 1) {
        throw new Error("Bitte jede Antwortgruppe genau einmal beantworten.");
      }
    }
  }

  if (aufgabe.kritischeAntworten !== undefined) {
    if (
      !Array.isArray(aufgabe.kritischeAntworten) ||
      aufgabe.kritischeAntworten.some(
        id => typeof id !== "string" || !optionenIds.includes(id)
      ) ||
      new Set(aufgabe.kritischeAntworten).size !==
        aufgabe.kritischeAntworten.length ||
      aufgabe.kritischeAntworten.some(
        id => aufgabe.richtigeAntworten.includes(id)
      )
    ) {
      throw new Error("Ungültige sicherheitskritische Antwortoptionen.");
    }
  }

  const richtigeAntworten = new Set(aufgabe.richtigeAntworten);
  const ausgewaehlt = new Set(ausgewaehlteAntworten);

  const korrekt =
    richtigeAntworten.size === ausgewaehlt.size &&
    [...richtigeAntworten].every(id => ausgewaehlt.has(id));

  const teilpunktfehler = pruefeTeilpunkte(aufgabe);

  if (teilpunktfehler) {
    throw new Error(teilpunktfehler);
  }

  let punkte = korrekt ? aufgabe.maxPunkte : 0;

  if (aufgabe.punkteProOption !== undefined) {
    punkte = aufgabe.optionen.reduce(
      (summe, option) => {
        const soll = richtigeAntworten.has(option.id);
        const ist = ausgewaehlt.has(option.id);

        return summe + (
          soll === ist
            ? aufgabe.punkteProOption[option.id]
            : 0
        );
      },
      0
    );
  }

  if (istGruppenaufgabe(aufgabe)) {
    punkte = aufgabe.gruppen.reduce(
      (summe, gruppe) => {
        const richtig = aufgabe.optionen.some(
          option =>
            option.gruppeId === gruppe.id &&
            ausgewaehlt.has(option.id) &&
            richtigeAntworten.has(option.id)
        );

        return summe + (richtig ? gruppe.punkte : 0);
      },
      0
    );
  }

  return {
    abgeschlossen: true,
    punkte,
    korrekt,
    sicherheitskritisch:
      aufgabe.kritischeAntworten !== undefined
        ? ausgewaehlteAntworten.some(
            id => aufgabe.kritischeAntworten.includes(id)
          )
        : aufgabe.sicherheitskritisch === true && !korrekt
  };
}
