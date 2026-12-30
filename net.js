// The only file in this project that makes a network request. A test fails
// if any other file does.
//
// It can reach exactly two addresses, both fixed below. Neither is built
// from anything typed, loaded or received. The page's content security
// policy allows the same two hosts and nothing else, so the browser itself
// refuses any other address.
//
// It is handed finished headers and a finished body by ai.js. It does not
// know which header holds the key, never reads a header back, never logs
// anything, and never puts an error's text into what it returns.
(function (root) {
  "use strict";

  var ENDPOINTS = Object.freeze({
    anthropic: "https://api.anthropic.com/v1/messages",
    openai: "https://api.openai.com/v1/chat/completions",
  });

  var LIMITS = Object.freeze({
    // Requests in flight at once.
    concurrency: 1,
    // How long one request may take before it is dropped.
    timeoutMs: 120000,
    // How many times a "slow down" reply is tried again, and the longest wait.
    retries: 2,
    maxWaitMs: 30000,
    // The most jobs one run takes, and the longest reply that is kept.
    jobs: 1,
    reply: 400000,
  });

  function own(object, key) {
    return Object.prototype.hasOwnProperty.call(object, key);
  }

  // Waits, unless `cancel` settles first.
  function pause(ms, cancel) {
    var timer;
    return Promise.race([
      new Promise(function (resolve) {
        timer = setTimeout(resolve, ms);
      }),
      cancel.then(function () {
        clearTimeout(timer);
      }),
    ]);
  }

  // How long to wait before trying again after a 429.
  function retryDelay(response, attempt) {
    var seconds = NaN;
    try {
      seconds = Number(response.headers.get("retry-after"));
    } catch (error) {}
    var ms = isFinite(seconds) && seconds > 0 ? seconds * 1000 : 2000 * Math.pow(2, attempt);
    return Math.min(ms, LIMITS.maxWaitMs);
  }

  // Runs a list of jobs, one at a time. This tool sends one request for one set of notes.
  //
  //   options.provider    "anthropic" or "openai"
  //   options.jobs        a list of anything; each is passed back to build and onResult
  //   options.build(job)  returns { ok: true, headers, body } for that job
  //   options.onResult(job, outcome)  called once for each job
  //   options.fetch, options.wait, options.timeoutMs, options.concurrency
  //                       stand-ins for tests; the page passes none of them
  //
  // An outcome is one of
  //   { kind: "reply", status, text }   the provider answered
  //   { kind: "timeout" } { kind: "network" } { kind: "stopped" } { kind: "invalid" }
  //   { kind: "notsent", why }          never sent: "stopped", "auth" or "rate"
  //
  // Returns { stop, done }. `stop()` drops what is in flight and sends
  // nothing more. `done` resolves with the counts once every job has an outcome.
  function run(options) {
    var summary = { total: 0, sent: 0, replies: 0, failed: 0, notSent: 0, halted: null };
    var provider = options && options.provider;
    if (!options || !own(ENDPOINTS, provider) || !Array.isArray(options.jobs) || typeof options.build !== "function") {
      return { stop: function () {}, done: Promise.resolve(summary) };
    }
    var url = ENDPOINTS[provider];
    var send = typeof options.fetch === "function" ? options.fetch : root.fetch.bind(root);
    var wait = typeof options.wait === "function" ? options.wait : pause;
    var timeoutMs = options.timeoutMs > 0 ? options.timeoutMs : LIMITS.timeoutMs;
    var limit = Math.max(1, Math.min(options.concurrency > 0 ? options.concurrency : LIMITS.concurrency, LIMITS.concurrency));
    var jobs = options.jobs.slice(0, LIMITS.jobs);
    var onResult = typeof options.onResult === "function" ? options.onResult : function () {};

    var next = 0;
    var halted = null;
    var inFlight = [];
    var cancelWaits;
    var cancelled = new Promise(function (resolve) {
      cancelWaits = resolve;
    });
    summary.total = jobs.length;

    function report(job, outcome) {
      if (outcome.kind === "reply") summary.replies++;
      else if (outcome.kind === "notsent") summary.notSent++;
      else summary.failed++;
      try {
        onResult(job, outcome);
      } catch (error) {}
    }

    // One request, with its own timer. Resolves with an outcome; never rejects.
    function attempt(request) {
      var controller = new AbortController();
      var timedOut = false;
      var timer = setTimeout(function () {
        timedOut = true;
        controller.abort();
      }, timeoutMs);
      inFlight.push(controller);
      function finish(outcome) {
        clearTimeout(timer);
        var at = inFlight.indexOf(controller);
        if (at !== -1) inFlight.splice(at, 1);
        return outcome;
      }
      var started;
      try {
        started = send(url, {
          method: "POST",
          headers: request.headers,
          body: request.body,
          signal: controller.signal,
          mode: "cors",
          credentials: "omit",
          cache: "no-store",
          redirect: "error",
          referrerPolicy: "no-referrer",
        });
      } catch (error) {
        return Promise.resolve(finish({ kind: "network" }));
      }
      // Settles as soon as the request is dropped, even if the browser is slow to notice.
      var dropped = new Promise(function (resolve, reject) {
        controller.signal.addEventListener("abort", function () {
          reject(new Error("dropped"));
        });
      });
      var answered = Promise.resolve(started).then(function (response) {
        return Promise.resolve(response.text()).then(function (text) {
          return { kind: "reply", status: response.status, text: String(text).slice(0, LIMITS.reply), response: response };
        });
      });
      // If the request is dropped first, a late failure of it is ignored.
      answered.catch(function () {});
      return Promise.race([answered, dropped])
        .then(finish)
        .catch(function () {
          // The error's own text is dropped on purpose.
          return finish({ kind: halted === "stopped" ? "stopped" : timedOut ? "timeout" : "network" });
        });
    }

    // One job: build it, send it, and try again a little later on a 429.
    function work(job) {
      var request;
      try {
        request = options.build(job);
      } catch (error) {
        request = null;
      }
      if (!request || request.ok !== true || typeof request.body !== "string" || !request.headers) return Promise.resolve({ kind: "invalid" });
      summary.sent++;
      function go(tries) {
        return attempt(request).then(function (outcome) {
          if (outcome.kind !== "reply") return outcome;
          var response = outcome.response;
          delete outcome.response;
          if (outcome.status === 429 && tries < LIMITS.retries && halted === null) {
            return wait(retryDelay(response, tries), cancelled).then(function () {
              return halted === null ? go(tries + 1) : outcome;
            });
          }
          // A refused key or a lasting "slow down" will be the same for every
          // try, so nothing more is sent.
          if ((outcome.status === 401 || outcome.status === 403) && halted === null) halted = "auth";
          if (outcome.status === 429 && halted === null) halted = "rate";
          return outcome;
        });
      }
      return go(0);
    }

    function lane() {
      if (next >= jobs.length) return Promise.resolve();
      var job = jobs[next++];
      if (halted !== null) {
        report(job, { kind: "notsent", why: halted });
        return lane();
      }
      return work(job).then(function (outcome) {
        report(job, outcome);
        return lane();
      });
    }

    var lanes = [];
    for (var i = 0; i < Math.min(limit, jobs.length); i++) lanes.push(lane());
    var done = Promise.all(lanes).then(function () {
      summary.halted = halted;
      return summary;
    });

    function stop() {
      if (halted === null || halted === "auth" || halted === "rate") halted = "stopped";
      inFlight.slice().forEach(function (controller) {
        try {
          controller.abort();
        } catch (error) {}
      });
      cancelWaits();
    }

    return { stop: stop, done: done };
  }

  var api = { ENDPOINTS: ENDPOINTS, LIMITS: LIMITS, run: run };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CallNotesNet = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
