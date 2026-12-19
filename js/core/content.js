/* Fixed content: reasons, tips, breathing styles, milestones, themes, tags. */
(function (root) {
  "use strict";
  var TRIG = [
    ["stress", "Stress"],
    ["boredom", "Boredom"],
    ["fatigue", "Fatigue"],
    ["lonely", "Loneliness"],
    ["screen", "Late at night"],
    ["pressure", "Peer pressure"],
    ["lowmood", "Low mood"]
  ];
  var CTX = [
    ["alone", "Home alone"],
    ["bedroom", "Bedroom"],
    ["inbed", "In bed"],
    ["out", "Out with others"],
    ["work", "Work or school"]
  ];
  var WHEN = [
    ["morning", "Morning"],
    ["afternoon", "Afternoon"],
    ["evening", "Evening"],
    ["late", "After 11 PM"]
  ];
  var WHEN_URGE = [
    ["morning", "Morning (5 to 12)"],
    ["afternoon", "Afternoon (12 to 5)"],
    ["evening", "Evening (5 to 11)"],
    ["late", "Late night (11 to 5)"]
  ];
  var MOODS = [
    [1, "Awful"],
    [2, "Low"],
    [3, "Okay"],
    [4, "Good"],
    [5, "Great"]
  ];

  var COMMON = [
    {
      id: "faith",
      name: "Faith",
      msg: "I want to live in line with my faith and values. I can choose that right now."
    },
    {
      id: "relationships",
      name: "Healthy relationships",
      msg: "I want real, healthy, honest relationships. This urge is not what I want for the people I love."
    },
    { id: "selfrespect", name: "Self-respect", msg: "Every time I wait it out, I trust and respect myself more." },
    {
      id: "health",
      name: "My health",
      msg: "My body and energy matter. Better sleep and more energy are waiting on the other side of this."
    },
    {
      id: "clarity",
      name: "Clear mind",
      msg: "I want less guilt and a clearer head. The urge passes, the clarity stays."
    },
    {
      id: "goals",
      name: "Goals and focus",
      msg: "I have goals worth my time and attention. Don't trade them for ten minutes."
    },
    { id: "family", name: "Family", msg: "The people who love me deserve the best version of me." },
    { id: "confidence", name: "Confidence", msg: "I build real confidence by keeping promises to myself." },
    { id: "freedom", name: "Freedom", msg: "I want to make my own choices instead of being run by an urge." },
    {
      id: "sleep",
      name: "Better sleep",
      msg: "Late nights cost me tomorrow. Choosing sleep now means a better morning."
    },
    {
      id: "time",
      name: "My time",
      msg: "That time is better spent on things I'll be proud of. Ten minutes from now I'll be glad I waited."
    },
    { id: "presence", name: "Being present", msg: "I want to be fully here for my life, not escaping from it." },
    { id: "integrity", name: "Integrity", msg: "I want my private choices to match the person I say I am." },
    {
      id: "mood",
      name: "Mood and motivation",
      msg: "I feel lighter and more driven when I stay clear. Don't trade tomorrow's mood for a short rush."
    },
    {
      id: "discipline",
      name: "Discipline",
      msg: "Self-control is a muscle. Every urge I ride out makes the next one weaker."
    },
    {
      id: "future",
      name: "My future",
      msg: "The person I'm becoming will thank me for what I do in the next ten minutes."
    },
    { id: "purpose", name: "Purpose", msg: "I want a life with direction. This urge has none." },
    {
      id: "strength",
      name: "Strength and fitness",
      msg: "I'm building my body and my habits. This urge is just noise next to that."
    }
  ];
  var TIPS_BASE = [
    "Stand up and leave the room you're in.",
    "Go outside or take a walk around the block.",
    "Do 20 pushups or squats.",
    "Take a shower or wash your face.",
    "Message or call a friend. Say hi, you don't have to explain.",
    "Put your phone in another room."
  ];
  var FOCUS = [
    {
      id: "general",
      name: "Anything",
      label: "My habit",
      tips: TIPS_BASE,
      note: "Changing a habit takes practice. Focus on one day at a time, and use the help button whenever an urge hits.",
      extra: []
    },
    {
      id: "porn",
      name: "Porn",
      label: "Porn",
      tips: TIPS_BASE.concat(["Leave your bedroom and sit somewhere other people are."]),
      note: "Blocking triggers and keeping devices out of the bedroom at night makes the first few weeks much easier.",
      extra: [
        {
          id: "respect",
          name: "Respect for others",
          msg: "I want to see people as people, not as images. Respect starts with what I choose to feed my mind."
        },
        {
          id: "intimacy",
          name: "Real intimacy",
          msg: "I want real closeness with someone, not a substitute that leaves me emptier."
        }
      ]
    },
    {
      id: "nicotine",
      name: "Smoking / vaping",
      label: "Smoking / vaping",
      tips: [
        "Drink a glass of cold water slowly. A craving passes in a few minutes.",
        "Brush your teeth or chew gum.",
        "Step outside, but away from where you usually smoke or vape.",
        "Do 20 pushups or squats to burn off the restless energy.",
        "Message or call a friend. You don't have to explain.",
        "Put your pack or vape out of reach, or throw it away."
      ],
      note: "Nicotine cravings peak within the first few days and each wave usually lasts only 3 to 5 minutes.",
      extra: [
        { id: "n_lungs", name: "My lungs", msg: "Every breath gets easier. I'm giving my body time to heal." },
        {
          id: "n_money",
          name: "My money",
          msg: "That money adds up fast. I'd rather spend it on something I actually enjoy."
        },
        { id: "n_craving", name: "Cravings pass", msg: "A craving lasts a few minutes. I've outlasted harder ones." },
        {
          id: "n_people",
          name: "The people around me",
          msg: "I want to be around the people I love without the smell, the cough and the guilt."
        }
      ]
    },
    {
      id: "alcohol",
      name: "Alcohol",
      label: "Alcohol",
      tips: [
        "Pour a drink you like without alcohol: sparkling water, tea or juice.",
        "Eat something and drink water. Hunger and thirst can feel like a craving.",
        "Leave the place where you'd usually drink.",
        "Go for a walk or a quick workout.",
        "Call or message someone who supports you.",
        "Keep alcohol out of the house tonight, or pour it out."
      ],
      note: "If you drink heavily every day, talk to a doctor before stopping suddenly. Quitting cold turkey can be dangerous.",
      extra: [
        { id: "a_morning", name: "Better mornings", msg: "I want to wake up clear-headed and proud of last night." },
        {
          id: "a_control",
          name: "Staying in control",
          msg: "I decide what I do. A drink doesn't get to decide for me."
        },
        {
          id: "a_body",
          name: "My body is healing",
          msg: "Every sober day gives my body, my sleep and my skin a chance to recover."
        },
        {
          id: "a_people",
          name: "Being there for people",
          msg: "I want to be present and reliable for the people who count on me."
        }
      ]
    },
    {
      id: "gambling",
      name: "Gambling",
      label: "Gambling",
      tips: [
        "Close the betting app or site and put your phone in another room.",
        "Move money out of reach: transfer it to savings or hand your card to someone you trust.",
        "Go outside or take a walk around the block.",
        "Call or message someone who knows. You don't have to explain.",
        "Write down what your last bet cost you, then read it out loud.",
        "Do something with your hands: a shower, 20 pushups or the dishes."
      ],
      note: "Many betting sites and apps offer self-exclusion that blocks you for good. It's worth setting up while you're feeling calm.",
      extra: [
        {
          id: "g_money",
          name: "My money",
          msg: "Money lost never comes back. Every dollar I keep is a dollar I can use on something real."
        },
        {
          id: "g_chase",
          name: "No chasing",
          msg: "The next bet won't fix the last one. The odds don't care how I feel."
        },
        { id: "g_trust", name: "Trust", msg: "I'm rebuilding trust with the people I care about, one day at a time." },
        {
          id: "g_stress",
          name: "Less stress",
          msg: "I want a life without the constant stress of owing, hiding and hoping."
        }
      ]
    },
    {
      id: "social",
      name: "Social media",
      label: "Social media",
      tips: [
        "Put your phone in another room, or hand it to someone.",
        "Log out of the app, or turn on a screen time limit.",
        "Stand up, stretch and get some fresh air.",
        "Pick up a book, a pen or an instrument for ten minutes.",
        "Message or call someone instead of scrolling.",
        "Take a shower or wash your face."
      ],
      note: "Turning off notifications or moving the apps off your home screen stops your thumb from opening them on autopilot.",
      extra: [
        {
          id: "s_hours",
          name: "Getting my hours back",
          msg: "Those hours add up to days. I want them back for things I care about."
        },
        { id: "s_focus", name: "My attention", msg: "I want to be able to focus deeply again." },
        {
          id: "s_compare",
          name: "Less comparison",
          msg: "Scrolling makes me compare and feel worse. I'd rather feel okay about my own life."
        },
        { id: "s_real", name: "Real life", msg: "The best moments are in front of me, not on a screen." }
      ]
    },
    {
      id: "gaming",
      name: "Gaming",
      label: "Gaming",
      tips: [
        "Turn off the console or PC and walk away from the screen.",
        "Go outside or take a walk around the block.",
        "Do 20 pushups or squats.",
        "Message or call a friend. In person is even better.",
        "Start one small real-world task: tidy a shelf or make a snack.",
        "Put your controller or phone in another room."
      ],
      note: "Unplugging the console or uninstalling the game adds just enough friction to stop you from starting a match without thinking.",
      extra: [
        {
          id: "gm_goals",
          name: "Real-life goals",
          msg: "I have things I want to build outside the game. Today counts toward them."
        },
        {
          id: "gm_people",
          name: "Time with people",
          msg: "I'd rather be with people I care about than one more match."
        },
        {
          id: "gm_sleep",
          name: "Sleep and energy",
          msg: "One more round costs me tomorrow. I want to feel rested and sharp."
        },
        { id: "gm_control", name: "My choice", msg: "I play when I choose to, not because I can't stop." }
      ]
    }
  ];
  var ALL_REASONS = COMMON.concat.apply(
    COMMON,
    FOCUS.map(function (f) {
      return f.extra;
    })
  );
  function focusObj(id) {
    return (
      FOCUS.filter(function (f) {
        return f.id === id;
      })[0] || FOCUS[0]
    );
  }
  function presetsFor(id) {
    return focusObj(id).extra.concat(COMMON);
  }

  var BREATHS = [
    {
      id: "calm",
      name: "Calm",
      desc: "In for 4, out for 4. Repeat.",
      ph: [
        ["Breathe in", 4, 1],
        ["Breathe out", 4, 0.6]
      ]
    },
    {
      id: "box",
      name: "Box",
      desc: "In 4, hold 4, out 4, hold 4. Steady and grounding.",
      ph: [
        ["Breathe in", 4, 1],
        ["Hold", 4, 1],
        ["Breathe out", 4, 0.6],
        ["Hold", 4, 0.6]
      ]
    },
    {
      id: "478",
      name: "4-7-8",
      desc: "In 4, hold 7, out 8. Slows a racing mind.",
      ph: [
        ["Breathe in", 4, 1],
        ["Hold", 7, 1],
        ["Breathe out", 8, 0.6]
      ]
    },
    {
      id: "long",
      name: "Long exhale",
      desc: "In for 4, out for 6. A longer exhale calms the body.",
      ph: [
        ["Breathe in", 4, 1],
        ["Breathe out", 6, 0.6]
      ]
    },
    {
      id: "sigh",
      name: "Double inhale",
      desc: "Two quick breaths in through the nose, then a slow breath out. Fastest way to release tension.",
      ph: [
        ["Breathe in", 2, 0.85],
        ["Sip in more", 1, 1],
        ["Breathe out", 6, 0.6]
      ]
    }
  ];

  var MS = [
    [1, "Day one"],
    [3, "Getting going"],
    [7, "One week"],
    [14, "Two weeks"],
    [30, "One month"],
    [60, "Two months"],
    [90, "Three months"],
    [180, "Half a year"],
    [365, "One full year"]
  ];
  var CM = {
    1: "Day one is done. Every streak starts here.",
    3: "Three days in. You're proving you can do this.",
    7: "A full week. That's real momentum.",
    14: "Two weeks. You're building a new normal.",
    30: "A whole month. Be proud of that.",
    60: "Two months of choosing yourself.",
    90: "Three months. This is who you are now.",
    180: "Half a year. Look how far you've come.",
    365: "One full year. Incredible."
  };

  var THEMES = {
    sage: { name: "Sage", c: "#7DA487" },
    sky: { name: "Sky", c: "#7DB3DE" },
    lavender: { name: "Lavender", c: "#A99BE0" },
    blush: { name: "Blush", c: "#E597A8" },
    peach: { name: "Peach", c: "#F2A07A" },
    butter: { name: "Butter", c: "#E2BE5C" },
    mint: { name: "Mint", c: "#6CC2A8" },
    oat: { name: "Oat", c: "#C4AD8A" },
    mono: { name: "Monochrome", c: "#121413", cd: "#f3f4f2" }
  };
  var ORDER = ["sage", "sky", "lavender", "blush", "peach", "butter", "mint", "oat", "mono", "custom"];

  var CURRENCIES = [
    "USD",
    "EUR",
    "GBP",
    "ILS",
    "CAD",
    "AUD",
    "NZD",
    "INR",
    "JPY",
    "CHF",
    "SEK",
    "NOK",
    "DKK",
    "PLN",
    "BRL",
    "MXN",
    "ZAR",
    "SGD",
    "KRW",
    "TRY"
  ];

  /* What happens in the body after stopping, for the addictions where health
     services publish a timeline. [minutes after the last slip, label, what changes].
     Nicotine: NHS (nhs.uk "What happens when you quit") and Smokefree.gov (US
     National Cancer Institute). Alcohol: Alcohol Change UK ("What happens to your
     body when you take a break from alcohol") and UNSW Sydney / The Conversation
     (2025, "Even a day off alcohol makes a difference"). General guides: bodies differ. */
  var H = 60,
    DY = 1440;
  var RECOVERY = {
    nicotine: {
      src: "Sources: NHS (UK) and Smokefree.gov (US National Cancer Institute).",
      note: "Based on quitting smoking. If you only vaped, the carbon monoxide changes don't apply.",
      steps: [
        [20, "20 minutes", "Your pulse starts returning to normal."],
        [8 * H, "8 hours", "The carbon monoxide in your blood has halved and your oxygen levels are recovering."],
        [
          48 * H,
          "48 hours",
          "Carbon monoxide has left your body. Your lungs start clearing mucus, and taste and smell improve."
        ],
        [72 * H, "72 hours", "Breathing feels easier as your airways relax, and your energy picks up."],
        [14 * DY, "2 to 12 weeks", "Your circulation improves."],
        [
          91 * DY,
          "3 to 9 months",
          "Coughing, wheezing and breathing problems ease as your lung function improves by up to 10%."
        ],
        [365 * DY, "1 year", "Your risk of a heart attack is about half a smoker's."],
        [730 * DY, "2 to 5 years", "Your risk of stroke falls toward that of someone who never smoked."],
        [3652 * DY, "10 years", "Your risk of dying from lung cancer is about half a smoker's."]
      ]
    },
    alcohol: {
      src: "Sources: Alcohol Change UK and UNSW Sydney (The Conversation, 2025).",
      warn: "If you drink heavily every day, stopping suddenly can be dangerous. Talk to a doctor before you stop.",
      steps: [
        [DY, "1 day", "Your body is rehydrating and your blood sugar starts to settle."],
        [7 * DY, "1 week", "Your sleep improves, and you may have more energy and better concentration."],
        [14 * DY, "2 weeks", "You may have less heartburn and clearer thinking, and mornings get easier."],
        [21 * DY, "3 weeks", "Your short-term memory and focus can improve."],
        [30 * DY, "1 month", "Blood pressure tends to drop, and mood and anxiety often improve."],
        [
          182 * DY,
          "6 months",
          "Your liver keeps repairing. For moderate drinkers, liver damage may be fully reversed by now."
        ],
        [
          365 * DY,
          "1 year",
          "Your long-term risks of heart disease, stroke, type 2 diabetes and several cancers are lower."
        ]
      ]
    }
  };

  var api = {
    RECOVERY: RECOVERY,
    TRIG: TRIG,
    CTX: CTX,
    WHEN: WHEN,
    WHEN_URGE: WHEN_URGE,
    MOODS: MOODS,
    COMMON: COMMON,
    TIPS_BASE: TIPS_BASE,
    FOCUS: FOCUS,
    ALL_REASONS: ALL_REASONS,
    focusObj: focusObj,
    presetsFor: presetsFor,
    BREATHS: BREATHS,
    MS: MS,
    CM: CM,
    THEMES: THEMES,
    ORDER: ORDER,
    CURRENCIES: CURRENCIES
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else {
    root.UP = root.UP || {};
    root.UP.content = api;
  }
})(this);
