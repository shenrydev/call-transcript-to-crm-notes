// The built-in example. The call, the people, the two companies, the rival
// product and every number below are made up. They are here to show what
// the tool does, and they describe no real business and no real person.
(function (root) {
  "use strict";

  var TITLE = "Discovery call, Ostervane Outfitters (made-up example)";

  // A Tuesday. The dates said on the call are worked out from it.
  var CALL_DATE = "2026-12-15";

  var SELLERS = ["Maren Solvik", "Ibrahim Castellane"];

  // A made-up rival product, so the example shows a name being looked for.
  var LOOK_FOR = ["dunmarrow"];

  var TRANSCRIPT = [
    "[00:00:05] Maren Solvik: Thanks for making time, Odette. I have Ibrahim Castellane, our solutions engineer, with me.",
    "[00:00:14] Odette Farnsby: Happy to. Kwame Lindqvist, our IT manager, is on as well.",
    "[00:00:31] Maren Solvik: Before we start, what would make this call useful for you?",
    "[00:00:38] Odette Farnsby: We run 14 depots and the dispatch desk still builds the rota in a spreadsheet. It takes two planners about 6 hours every Monday.",
    "[00:01:12] Maren Solvik: How many people would need a login?",
    "[00:01:16] Odette Farnsby: Around 85 seats to start, maybe 120 seats by summer.",
    "[00:01:40] Kwame Lindqvist: My concern is the integration with our payroll system. The last vendor promised that and it took nine months.",
    "[00:02:05] Ibrahim Castellane: Understood. I'll send the integration guide and a sample export by Friday.",
    "[00:02:20] Kwame Lindqvist: Does it support single sign-on?",
    "[00:02:24] Ibrahim Castellane: Yes, it does, with the standard protocols.",
    "[00:02:40] Odette Farnsby: We are also looking at Dunmarrow. Their quote was $38,000 a year.",
    "[00:03:02] Maren Solvik: That helps. Do you have a budget set aside for this?",
    "[00:03:09] Odette Farnsby: We have a budget of $45,000 for the first year, but honestly I'm worried that is too expensive once training is added.",
    "[00:03:35] Maren Solvik: Who else needs to sign off?",
    "[00:03:40] Odette Farnsby: Rosalind Achterberg, our CFO, approves anything over $25,000.",
    "[00:03:52] Maren Solvik: How long does her approval take?",
    "[00:03:57] Odette Farnsby: I'm not sure, let me get back to you.",
    "[00:04:10] Maren Solvik: When do you need this live?",
    "[00:04:14] Odette Farnsby: The current contract ends at the end of the month, but realistically we want to be live by March 1.",
    "[00:04:40] Kwame Lindqvist: What happens to our data if we cancel?",
    "[00:04:46] Maren Solvik: Good question. I'll check with our security team and get back to you.",
    "[00:05:05] Odette Farnsby: Can you send a proposal?",
    "[00:05:08] Maren Solvik: Yes. I'll send the proposal with both seat counts by next Thursday, and we will set up a technical session with Kwame in two weeks.",
    "[00:05:30] Odette Farnsby: Good. I will introduce you to Rosalind by email tomorrow.",
    "[00:05:41] Maren Solvik: Thank you both. Talk soon.",
  ].join("\n");

  // Two later made-up calls with the same made-up buyer, for the example
  // deal timeline. Each is read by the same rules as the call above.
  var LATER_CALLS = [
    {
      title: "Technical follow-up, Ostervane Outfitters (made-up example)",
      // A Tuesday, one week after the first call.
      callDate: "2026-12-22",
      transcript: [
        "[00:00:04] Maren Solvik: Thanks for joining again. Did the integration guide and the sample export reach you?",
        "[00:00:12] Kwame Lindqvist: Yes, both arrived. The payroll export format looks workable.",
        "[00:00:25] Odette Farnsby: The proposal came through as well. The price for 120 seats is higher than I expected.",
        "[00:00:41] Maren Solvik: Understood. I'll send a revised proposal with a two year option by Wednesday.",
        "[00:00:58] Kwame Lindqvist: I am still worried about the single sign-on setup on our side.",
        "[00:01:10] Ibrahim Castellane: We will schedule a sandbox walkthrough with your identity team next week.",
        "[00:01:24] Odette Farnsby: Who signs the data processing agreement on your side?",
        "[00:01:31] Maren Solvik: I'm not sure, I'll find out and get back to you.",
        "[00:01:44] Odette Farnsby: Good. I will send the list of depot managers by Friday.",
      ].join("\n"),
    },
    {
      title: "Commercial review, Ostervane Outfitters (made-up example)",
      // A Tuesday, three weeks after the second call.
      callDate: "2027-01-12",
      transcript: [
        "[00:00:06] Maren Solvik: Happy new year. Did the revised proposal with the two year option work for you?",
        "[00:00:15] Odette Farnsby: It did. Rosalind Achterberg, our CFO, wants the security review finished before she signs.",
        "[00:00:30] Ibrahim Castellane: The sandbox walkthrough went well, and single sign-on is working in the test tenant.",
        "[00:00:44] Kwame Lindqvist: Agreed. My remaining concern is the payroll cutover date.",
        "[00:00:57] Maren Solvik: I'll send the security questionnaire answers by Thursday.",
        "[00:01:08] Odette Farnsby: When can we expect the order form?",
        "[00:01:14] Maren Solvik: I will send the order form by end of the month.",
      ].join("\n"),
    },
  ];

  var api = { TITLE: TITLE, CALL_DATE: CALL_DATE, SELLERS: SELLERS, LOOK_FOR: LOOK_FOR, TRANSCRIPT: TRANSCRIPT, LATER_CALLS: LATER_CALLS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CallNotesSample = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
