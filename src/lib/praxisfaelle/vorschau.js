import {
  pruefeFallkonfiguration
} from "./konfigurationspruefung.js";

export function erstelleFallvorschau(fall, anzahl) {
  if (
    !Number.isInteger(anzahl) ||
    anzahl < 1 ||
    anzahl >= fall.aufgaben.length
  ) {
    throw new Error("Ungültige Anzahl kostenloser Aufgaben.");
  }

  const vorschau = {
    id: fall.id,
    titel: fall.titel,
    beschreibung: fall.beschreibung,
    patient: {
      name: fall.patient.name,
      alter: fall.patient.alter,
      situation: fall.patient.situation
    },
    phasen: fall.phasen
      .filter(phase => phase.start <= anzahl)
      .map(phase => ({
        id: phase.id,
        titel: phase.titel,
        start: phase.start,
        ende: Math.min(phase.ende, anzahl)
      })),
    aufgaben: fall.aufgaben.slice(0, anzahl),
    quellenstand: fall.quellenstand,
    quellen: Array.isArray(fall.quellen)
      ? fall.quellen.map(quelle => ({
          titel: quelle.titel,
          url: quelle.url
        }))
      : []
  };

  const pruefung = pruefeFallkonfiguration(vorschau);

  if (!pruefung.gueltig) {
    throw new Error(pruefung.fehler.join("; "));
  }

  return vorschau;
}
