/* MoversBoard - market screener for traders.
   All numbers come from the CoinGecko public API. No advice, no calls, just what moved.
   Optional ?apiBase= override exists so a local dev proxy can stand in for the API.
   Optional ?tab=gainers|losers|surge|solana|trending deep-links a board. */
(function () {
  "use strict";

  var params = new URLSearchParams(location.search);
  var API = params.get("apiBase") || "https://api.coingecko.com/api/v3";
  var REFRESH_MS = 2 * 60 * 1000;
  var SURGE_STAGGER_MS = 700;

  // Coins whose price barely moves or which duplicate another coin: leave them out
  // of the gainers and losers boards so the board shows real market moves.
  var EXCLUDED_SYMBOLS = {
    usdt: 1, usdc: 1, dai: 1, usde: 1, fdusd: 1, tusd: 1, usdp: 1, pyusd: 1,
    usdd: 1, susd: 1, frax: 1, lusd: 1, gusd: 1, busd: 1, usd1: 1,
    wbtc: 1, weth: 1, steth: 1, wsteth: 1, weeth: 1, reth: 1, cbeth: 1, wsol: 1
  };

  var state = {
    markets250: [],
    globalData: null,
    solanaEco: [],
    pools: [],
    trending: [],
    trendingPrices: {},
    surgeRows: [],
    surgeRunning: false,
    surgeDone: false
  };

  var $ = function (id) { return document.getElementById(id); };

  /* ---------- formatting ---------- */
  var nfInt = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });
  var nf2 = new Intl.NumberFormat("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function fmtMoney(n) {
    if (n == null || isNaN(n)) return "-";
    if (n >= 1000) return "$" + nfInt.format(n);
    if (n >= 1) return "$" + nf2.format(n);
    if (n >= 0.01) return "$" + n.toFixed(4);
    return "$" + n.toFixed(6);
  }
  function fmtCompact(n) {
    if (n == null || isNaN(n)) return "-";
    if (n >= 1e12) return "$" + (n / 1e12).toFixed(2) + "T";
    if (n >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
    if (n >= 1e6) return "$" + (n / 1e6).toFixed(1) + "M";
    if (n >= 1e3) return "$" + (n / 1e3).toFixed(1) + "K";
    return "$" + nfInt.format(n);
  }
  function fmtPct(n) {
    if (n == null || isNaN(n)) return "-";
    var cls = n > 0.05 ? "up" : n < -0.05 ? "down" : "flat";
    var sign = n > 0 ? "+" : "";
    return '<span class="pct ' + cls + '">' + sign + n.toFixed(2) + "%</span>";
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function coinCell(c) {
    return '<span class="coin-cell"><img src="' + esc(c.image) + '" alt="" loading="lazy" onerror="this.style.display=\'none\'">' +
      '<span><span class="coin-name">' + esc(c.name) + '</span>' +
      '<span class="coin-symbol">' + esc(c.symbol) + '</span></span></span>';
  }
  function moverRow(c, rank) {
    return "<tr><td class=\"coin-rank\">" + rank + "</td><td>" + coinCell(c) + "</td>" +
      '<td class="num">' + fmtMoney(c.current_price) + "</td>" +
      '<td class="num">' + fmtPct(c.price_change_percentage_24h) + "</td>" +
      '<td class="num">' + fmtPct(c.price_change_percentage_7d_in_currency) + "</td>" +
      '<td class="num">' + fmtCompact(c.total_volume) + "</td>" +
      '<td class="num">' + fmtCompact(c.market_cap) + "</td></tr>";
  }

  /* ---------- fetching ---------- */
  function api(path) {
    return fetch(API + path, { headers: { Accept: "application/json" } }).then(function (res) {
      if (!res.ok) {
        var err = new Error("CoinGecko returned HTTP " + res.status + " for " + path);
        err.status = res.status;
        throw err;
      }
      return res.json();
    });
  }
  function setStatus(msg, isError) {
    var el = $("status");
    el.textContent = msg;
    el.className = "status" + (isError ? " error" : "");
  }

  /* ---------- breadth + header stats ---------- */
  function renderBreadth() {
    var top100 = state.markets250
      .slice()
      .sort(function (a, b) { return (a.market_cap_rank || 9999) - (b.market_cap_rank || 9999); })
      .slice(0, 100);
    if (!top100.length) {
      $("statBreadth").textContent = "-";
      $("statBreadthNote").textContent = "Market list did not load.";
      return;
    }
    var up = 0, down = 0, flat = 0;
    top100.forEach(function (c) {
      var p = c.price_change_percentage_24h;
      if (p == null || Math.abs(p) < 0.05) flat++;
      else if (p > 0) up++;
      else down++;
    });
    var total = up + down + flat || 1;
    $("statBreadth").textContent = up + " up / " + down + " down";
    $("breadthUp").style.width = (up / total * 100) + "%";
    $("breadthFlat").style.width = (flat / total * 100) + "%";
    $("breadthDown").style.width = (down / total * 100) + "%";
    var verdict = up > down + 10 ? "Broad rally: most of the top 100 rose."
      : down > up + 10 ? "Broad sell-off: most of the top 100 fell."
      : "Mixed day: no clear direction across the top 100.";
    $("statBreadthNote").textContent = verdict + " " + flat + " flat.";

    var g = state.globalData;
    if (g) {
      $("statMcap").textContent = fmtCompact(g.total_market_cap && g.total_market_cap.usd);
      var mc = g.market_cap_change_percentage_24h_usd;
      $("statMcapChange").textContent = mc == null ? "24h change not reported"
        : "24h " + (mc > 0 ? "+" : "") + mc.toFixed(2) + "%";
      var dom = g.market_cap_percentage && g.market_cap_percentage.btc;
      $("statBtcDom").textContent = dom == null ? "-" : dom.toFixed(1) + "%";
    }
    $("statUpdated").textContent = new Date().toLocaleTimeString("en-GB");
  }

  /* ---------- gainers / losers ---------- */
  function movers() {
    return state.markets250.filter(function (c) {
      return !EXCLUDED_SYMBOLS[(c.symbol || "").toLowerCase()] &&
        c.price_change_percentage_24h != null;
    });
  }
  function renderMovers() {
    var sorted = movers().slice().sort(function (a, b) {
      return b.price_change_percentage_24h - a.price_change_percentage_24h;
    });
    var gScope = parseInt($("gainersScope").value, 10);
    var lScope = parseInt($("losersScope").value, 10);
    var gainers = sorted.filter(function (c) { return (c.market_cap_rank || 9999) <= gScope; }).slice(0, 15);
    var losers = sorted.slice().reverse().filter(function (c) { return (c.market_cap_rank || 9999) <= lScope; }).slice(0, 15);
    $("gainersBody").innerHTML = gainers.length
      ? gainers.map(function (c, i) { return moverRow(c, i + 1); }).join("")
      : '<tr><td colspan="7" class="loading-cell">No gainers found in this scope.</td></tr>';
    $("losersBody").innerHTML = losers.length
      ? losers.map(function (c, i) { return moverRow(c, i + 1); }).join("")
      : '<tr><td colspan="7" class="loading-cell">No losers found in this scope.</td></tr>';
  }

  /* ---------- volume surge ---------- */
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function runSurge() {
    if (state.surgeRunning) return;
    var sorted = movers().slice().sort(function (a, b) {
      return b.price_change_percentage_24h - a.price_change_percentage_24h;
    });
    var picks = sorted.slice(0, 10).concat(sorted.slice(-10).reverse());
    if (!picks.length) return;
    state.surgeRunning = true;
    state.surgeRows = [];
    $("surgeBtn").disabled = true;
    $("surgeBody").innerHTML = '<tr><td colspan="6" class="loading-cell">Checking 30 day volume history…</td></tr>';

    var chain = Promise.resolve();
    picks.forEach(function (c, i) {
      chain = chain.then(function () {
        $("surgeProgress").textContent = "Checking " + (i + 1) + " of " + picks.length + ": " + c.name + "…";
        return api("/coins/" + encodeURIComponent(c.id) +
          "/market_chart?vs_currency=usd&days=30&interval=daily")
          .then(function (chart) {
            var vols = (chart.total_volumes || []).map(function (p) { return p[1]; });
            // Last entry is today, still in progress: average the finished days only.
            var past = vols.slice(0, -1);
            if (!past.length) return;
            var avg = past.reduce(function (s, v) { return s + v; }, 0) / past.length;
            state.surgeRows.push({
              coin: c,
              today: c.total_volume,
              avg: avg,
              surge: avg > 0 ? c.total_volume / avg : null
            });
          })
          .catch(function () {
            state.surgeRows.push({ coin: c, today: c.total_volume, avg: null, surge: null });
          })
          .then(function () { return sleep(SURGE_STAGGER_MS); });
      });
    });

    chain.then(function () {
      state.surgeRunning = false;
      state.surgeDone = true;
      $("surgeBtn").disabled = false;
      $("surgeProgress").textContent = "";
      var rows = state.surgeRows.slice().sort(function (a, b) {
        return (b.surge || 0) - (a.surge || 0);
      });
      $("surgeBody").innerHTML = rows.map(function (r, i) {
        var badge = r.surge == null
          ? '<span class="surge-badge cold">no data</span>'
          : r.surge >= 2
            ? '<span class="surge-badge hot">' + r.surge.toFixed(1) + "×</span>"
            : '<span class="surge-badge">' + r.surge.toFixed(1) + "×</span>";
        return "<tr><td class=\"coin-rank\">" + (i + 1) + "</td><td>" + coinCell(r.coin) + "</td>" +
          '<td class="num">' + fmtPct(r.coin.price_change_percentage_24h) + "</td>" +
          '<td class="num">' + fmtCompact(r.today) + "</td>" +
          '<td class="num">' + (r.avg == null ? "-" : fmtCompact(r.avg)) + "</td>" +
          '<td class="num">' + badge + "</td></tr>";
      }).join("");
      var hot = rows.filter(function (r) { return r.surge != null && r.surge >= 2; }).length;
      setStatus(hot + " of " + rows.length + " checked coins traded at 2× or more their usual daily volume.");
    });
  }

  /* ---------- Solana ---------- */
  function renderSolana() {
    var list = state.solanaEco;
    var sol = list.find(function (c) { return c.id === "solana"; }) ||
      state.markets250.find(function (c) { return c.id === "solana"; });
    if (sol) {
      $("solPrice").textContent = fmtMoney(sol.current_price);
      $("solChange").textContent = "24h " +
        (sol.price_change_percentage_24h > 0 ? "+" : "") +
        (sol.price_change_percentage_24h == null ? "-" : sol.price_change_percentage_24h.toFixed(2) + "%") +
        " · 7d " +
        (sol.price_change_percentage_7d_in_currency > 0 ? "+" : "") +
        (sol.price_change_percentage_7d_in_currency == null ? "-" : sol.price_change_percentage_7d_in_currency.toFixed(2) + "%");
      var g = state.globalData;
      if (g && g.total_market_cap && g.total_market_cap.usd && sol.market_cap) {
        $("solDom").textContent = "SOL is " +
          (sol.market_cap / g.total_market_cap.usd * 100).toFixed(1) +
          "% of total crypto market cap";
      }
    }
    $("solEcoCount").textContent = list.length ? String(list.length) : "-";

    var movers = list.filter(function (c) {
      return !EXCLUDED_SYMBOLS[(c.symbol || "").toLowerCase()] &&
        c.price_change_percentage_24h != null;
    }).sort(function (a, b) { return b.price_change_percentage_24h - a.price_change_percentage_24h; })
      .slice(0, 10);
    $("solanaBody").innerHTML = movers.length
      ? movers.map(function (c, i) { return moverRow(c, i + 1); }).join("")
      : '<tr><td colspan="7" class="loading-cell">No Solana ecosystem movers loaded.</td></tr>';

    var pools = state.pools.slice(0, 8);
    $("poolsBody").innerHTML = pools.length
      ? pools.map(function (p, i) {
        var a = p.attributes || {};
        var h24 = a.price_change_percentage && a.price_change_percentage.h24;
        var vol = a.volume_usd && a.volume_usd.h24;
        return "<tr><td class=\"coin-rank\">" + (i + 1) + "</td><td>" + esc(a.name || p.id) + "</td>" +
          '<td class="num">' + fmtMoney(parseFloat(a.base_token_price_usd)) + "</td>" +
          '<td class="num">' + fmtPct(h24 == null ? null : parseFloat(h24)) + "</td>" +
          '<td class="num">' + fmtCompact(vol == null ? null : parseFloat(vol)) + "</td></tr>";
      }).join("")
      : '<tr><td colspan="5" class="loading-cell">No trending pools loaded.</td></tr>';
  }

  /* ---------- trending ---------- */
  function renderTrending() {
    var coins = state.trending.slice(0, 7);
    $("trendingBody").innerHTML = coins.length
      ? coins.map(function (item, i) {
        var p = state.trendingPrices[item.id] || {};
        return "<tr><td class=\"coin-rank\">" + (i + 1) + "</td><td>" +
          '<span class="coin-cell"><img src="' + esc(item.small || item.thumb || "") + '" alt="" loading="lazy" onerror="this.style.display=\'none\'">' +
          '<span><span class="coin-name">' + esc(item.name) + '</span>' +
          '<span class="coin-symbol">' + esc(item.symbol) + "</span></span></span></td>" +
          '<td class="num">' + (item.market_cap_rank == null ? "-" : "#" + item.market_cap_rank) + "</td>" +
          '<td class="num">' + fmtMoney(p.usd) + "</td>" +
          '<td class="num">' + fmtPct(p.usd_24h_change) + "</td></tr>";
      }).join("")
      : '<tr><td colspan="5" class="loading-cell">No trending coins loaded.</td></tr>';
  }

  /* ---------- tabs ---------- */
  function showTab(name) {
    document.querySelectorAll(".tab").forEach(function (t) {
      t.classList.toggle("active", t.dataset.tab === name);
    });
    document.querySelectorAll(".panel").forEach(function (p) {
      p.classList.toggle("active", p.id === "panel-" + name);
    });
    if (name === "surge" && !state.surgeDone && !state.surgeRunning && state.markets250.length) {
      runSurge();
    }
  }
  document.querySelectorAll(".tab").forEach(function (t) {
    t.addEventListener("click", function () { showTab(t.dataset.tab); });
  });

  /* ---------- load ----------
     Each endpoint is independent: one failing (rate limit, bad gateway) must
     never blank the boards that did load. */
  function loadAll() {
    setStatus("Loading live market data…");
    var failures = [];
    function fail(label, err) {
      failures.push(label + " (" + err.message + ")");
    }

    var marketsP = api("/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=1&price_change_percentage=24h,7d")
      .then(function (d) { state.markets250 = d; })
      .catch(function (err) {
        fail("market list", err);
        $("gainersBody").innerHTML = '<tr><td colspan="7" class="loading-cell">Market list failed to load: ' + esc(err.message) + '. Refresh to try again.</td></tr>';
        $("losersBody").innerHTML = '<tr><td colspan="7" class="loading-cell">Market list failed to load: ' + esc(err.message) + '. Refresh to try again.</td></tr>';
      });
    var globalP = api("/global")
      .then(function (d) { state.globalData = d.data; })
      .catch(function (err) { fail("market totals", err); });
    var solP = api("/coins/markets?vs_currency=usd&category=solana-ecosystem&order=market_cap_desc&per_page=100&page=1&price_change_percentage=24h,7d")
      .then(function (d) { state.solanaEco = d; })
      .catch(function (err) {
        fail("Solana list", err);
        $("solanaBody").innerHTML = '<tr><td colspan="7" class="loading-cell">Solana list failed to load: ' + esc(err.message) + '. Refresh to try again.</td></tr>';
      });
    var poolsP = api("/onchain/networks/solana/trending_pools")
      .then(function (d) {
        state.pools = d.data || [];
        // Pools loaded (e.g. via the Netlify proxy with a key): show the panel.
        $("poolsPanel").style.display = "";
      })
      .catch(function () {
        // The public API returns 401 for trending pools: that endpoint needs
        // a Pro/Analyst key. Hide the pools section entirely instead of
        // showing a warning; the rest of the page is unaffected.
        $("poolsPanel").style.display = "none";
      });
    var trendP = api("/search/trending").then(function (d) {
      state.trending = (d.coins || []).map(function (c) { return c.item; });
      var ids = state.trending.map(function (c) { return c.id; }).join(",");
      if (!ids) return;
      return api("/simple/price?ids=" + encodeURIComponent(ids) +
        "&vs_currencies=usd&include_24hr_change=true")
        .then(function (p) { state.trendingPrices = p; })
        .catch(function (err) { fail("trending prices", err); });
    }).catch(function (err) {
      fail("trending searches", err);
      $("trendingBody").innerHTML = '<tr><td colspan="5" class="loading-cell">Trending searches failed to load: ' + esc(err.message) + '. Refresh to try again.</td></tr>';
    });

    Promise.all([marketsP, globalP, solP, poolsP, trendP]).then(function () {
      renderBreadth();
      renderMovers();
      renderSolana();
      renderTrending();
      // Deep-linked surge tab: markets were empty when the tab was shown,
      // so the surge check never started. Start it now that data is in.
      if (document.getElementById("panel-surge").classList.contains("active") &&
        !state.surgeDone && !state.surgeRunning && state.markets250.length) {
        runSurge();
      }
      if (failures.length) {
        setStatus("Live data loaded with " + failures.length + " part" +
          (failures.length === 1 ? "" : "s") + " missing: " + failures.join("; ") +
          ". Refresh to try again.", true);
      } else {
        setStatus("Live data loaded from CoinGecko. " +
          state.markets250.length + " coins tracked. Next refresh in 2 minutes.");
      }
    });
  }

  $("refreshBtn").addEventListener("click", function () {
    state.surgeDone = false;
    loadAll();
    if (document.getElementById("panel-surge").classList.contains("active")) runSurge();
  });
  $("gainersScope").addEventListener("change", renderMovers);
  $("losersScope").addEventListener("change", renderMovers);
  $("surgeBtn").addEventListener("click", runSurge);

  function tickClock() {
    $("clock").textContent = new Date().toLocaleTimeString("en-GB");
  }
  tickClock();
  setInterval(tickClock, 1000);
  setInterval(loadAll, REFRESH_MS);

  var startTab = params.get("tab");
  if (startTab && document.getElementById("panel-" + startTab)) showTab(startTab);
  loadAll();
})();
