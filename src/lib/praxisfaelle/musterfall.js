export const musterfall = {
  id: "musterfall-01",
  titel: "Technischer Musterfall",
  beschreibung: "Testkonfiguration für die PraxisMFA-Engine.",

  patient: {
    name: "Testperson",
    alter: 50,
    situation: "Neutrale Ausgangssituation für einen Funktionstest."
  },

  phasen: [
    {
      id: "phase-1",
      titel: "Ausgangssituation",
      start: 1,
      ende: 2
    },
    {
      id: "phase-2",
      titel: "Entscheidung",
      start: 3,
      ende: 4
    },
    {
      id: "phase-3",
      titel: "Abschluss",
      start: 5,
      ende: 5
    }
  ],

  aufgaben: [
    {
      id: "aufgabe-1",
      nummer: 1,
      phaseId: "phase-1",
      typ: "single-choice",
      titel: "Testaufgabe 1",
      frage: "Welche Antwort ist richtig?",
      maxPunkte: 10,
      optionen: [
        { id: "a", text: "Antwort A" },
        { id: "b", text: "Antwort B" }
      ],
      richtigeAntworten: ["a"],
      sicherheitskritisch: false
    },
    {
      id: "aufgabe-2",
      nummer: 2,
      phaseId: "phase-1",
      typ: "multiple-choice",
      titel: "Testaufgabe 2",
      frage: "Welche Antworten sind richtig?",
      maxPunkte: 10,
      optionen: [
        { id: "a", text: "Antwort A" },
        { id: "b", text: "Antwort B" },
        { id: "c", text: "Antwort C" }
      ],
      richtigeAntworten: ["a", "c"],
      sicherheitskritisch: false
    },
    {
      id: "aufgabe-3",
      nummer: 3,
      phaseId: "phase-2",
      typ: "single-choice",
      titel: "Testaufgabe 3",
      frage: "Welche Entscheidung ist richtig?",
      maxPunkte: 10,
      optionen: [
        { id: "a", text: "Entscheidung A (fachlich falsch)" },
        { id: "b", text: "Entscheidung B (richtig)" },
        { id: "c", text: "Entscheidung C (sicherheitskritisch)" }
      ],
      richtigeAntworten: ["b"],
      sicherheitskritisch: true,
      kritischeAntworten: ["c"],
      erklaerung: "Entscheidung B ist die richtige Antwort. Entscheidung A ist fachlich falsch, aber nicht sicherheitskritisch. Entscheidung C stellt eine sicherheitskritische Fehlentscheidung dar.",
      antwortErklaerungen: {
        a: "Entscheidung A ist im technischen Musterfall fachlich falsch, wird aber nicht als sicherheitskritischer Fehler bewertet.",
        b: "Entscheidung B ist die richtige Lösung. Für diese Antwort werden 10 Punkte vergeben.",
        c: "Entscheidung C ist falsch und wurde im technischen Musterfall ausdrücklich als sicherheitskritisch gekennzeichnet."
      }
    },
    {
      id: "aufgabe-4",
      nummer: 4,
      phaseId: "phase-2",
      typ: "multiple-choice",
      titel: "Testaufgabe 4",
      frage: "Welche Aussagen treffen zu?",
      maxPunkte: 10,
      optionen: [
        { id: "a", text: "Aussage A" },
        { id: "b", text: "Aussage B" },
        { id: "c", text: "Aussage C" }
      ],
      richtigeAntworten: ["a", "b"],
      sicherheitskritisch: false
    },
    {
      id: "aufgabe-5",
      nummer: 5,
      phaseId: "phase-3",
      typ: "single-choice",
      titel: "Testaufgabe 5",
      frage: "Welche Abschlussantwort ist richtig?",
      maxPunkte: 10,
      optionen: [
        { id: "a", text: "Abschluss A" },
        { id: "b", text: "Abschluss B" }
      ],
      richtigeAntworten: ["a"],
      sicherheitskritisch: false
    }
  ]
};


export const gruppenTestfall = {
  "id": "technischer-gruppentest-v1",
  "titel": "Technischer Funktionstest",
  "beschreibung": "Test der Zuordnungs- und Richtig/Falsch-Aufgaben.",
  "patient": {
    "name": "Technische Testperson",
    "alter": 40,
    "situation": "Ausschließlich neutrale Testdaten, kein medizinischer Patientenfall."
  },
  "phasen": [
    {
      "id": "testphase",
      "titel": "Funktionstest",
      "start": 1,
      "ende": 2
    }
  ],
  "aufgaben": [
    {
      "id": "test-1",
      "nummer": 1,
      "phaseId": "testphase",
      "typ": "zuordnung",
      "titel": "Zuordnungsaufgabe",
      "situation": "A gehört zu 1. B gehört zu 2.",
      "frage": "Ordne den Buchstaben die richtigen Zahlen zu.",
      "maxPunkte": 1.5,
      "gruppen": [
        {
          "id": "a",
          "titel": "Buchstabe A",
          "punkte": 1
        },
        {
          "id": "b",
          "titel": "Buchstabe B",
          "punkte": 0.5
        }
      ],
      "optionen": [
        {
          "id": "a1",
          "gruppeId": "a",
          "text": "1"
        },
        {
          "id": "a2",
          "gruppeId": "a",
          "text": "2"
        },
        {
          "id": "b1",
          "gruppeId": "b",
          "text": "1"
        },
        {
          "id": "b2",
          "gruppeId": "b",
          "text": "2"
        }
      ],
      "richtigeAntworten": [
        "a1",
        "b2"
      ],
      "sicherheitskritisch": false,
      "kritischeAntworten": [],
      "erklaerung": "A gehört zu 1 und B zu 2."
    },
    {
      "id": "test-2",
      "nummer": 2,
      "phaseId": "testphase",
      "typ": "richtig-falsch",
      "titel": "Richtig/Falsch-Bewertung",
      "frage": "Bewerte beide Aussagen.",
      "maxPunkte": 2,
      "gruppen": [
        {
          "id": "a",
          "titel": "2 + 2 = 4",
          "punkte": 1
        },
        {
          "id": "b",
          "titel": "3 + 3 = 7",
          "punkte": 1
        }
      ],
      "optionen": [
        {
          "id": "a1",
          "gruppeId": "a",
          "text": "Richtig"
        },
        {
          "id": "a2",
          "gruppeId": "a",
          "text": "Falsch"
        },
        {
          "id": "b1",
          "gruppeId": "b",
          "text": "Richtig"
        },
        {
          "id": "b2",
          "gruppeId": "b",
          "text": "Falsch"
        }
      ],
      "richtigeAntworten": [
        "a1",
        "b2"
      ],
      "sicherheitskritisch": false,
      "kritischeAntworten": [],
      "erklaerung": "2 + 2 ergibt 4. 3 + 3 ergibt 6."
    }
  ]
};
