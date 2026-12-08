// Use the public API so the dashboard also works on static hosts such as GitHub Pages.
const API_BASE = "https://api.chess.com/pub/player";
const RESULT_KEYS = { win: "wins", loss: "losses", draw: "draws" };
const TIME_CLASS_ORDER = ["bullet", "blitz", "rapid", "daily", "classical", "chess960"];
const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_PRESET_DAYS = 30;

const form = document.getElementById("search-form");
const usernameInput = document.getElementById("username");
const submitButton = document.getElementById("submit-button");
const statusPanel = document.getElementById("status-panel");
const heroAvatar = document.getElementById("hero-avatar");
const heroUsername = document.getElementById("hero-username");
const heroHandle = document.getElementById("hero-handle");
const filtersPanel = document.getElementById("filters-panel");
const presetButtons = document.getElementById("preset-buttons");
const startDateInput = document.getElementById("start-date");
const endDateInput = document.getElementById("end-date");
const timeClassSelect = document.getElementById("time-class");
const applyFiltersButton = document.getElementById("apply-filters");
const resetFiltersButton = document.getElementById("reset-filters");
const donutGrid = document.getElementById("donut-grid");
const summaryGrid = document.getElementById("summary-grid");
const streakGrid = document.getElementById("streak-grid");
const ratingModeButtons = document.getElementById("rating-mode-buttons");
const ratingSummary = document.getElementById("rating-summary");
const ratingChart = document.getElementById("rating-chart");
const chartTooltip = document.getElementById("chart-tooltip");
const finishBreakdown = document.getElementById("finish-breakdown");
const heatmapSummary = document.getElementById("heatmap-summary");
const weekdayHeatmap = document.getElementById("weekday-heatmap");
const hourHeatmap = document.getElementById("hour-heatmap");
const dailyTableHead = document.getElementById("daily-table-head");
const dailyTableBody = document.getElementById("daily-table-body");
const rangeLabel = document.getElementById("range-label");
const recentGames = document.getElementById("recent-games");
const lossReviewList = document.getElementById("loss-review-list");
const lossReviewDetail = document.getElementById("loss-review-detail");
const whiteOpenings = document.getElementById("white-openings");
const blackOpenings = document.getElementById("black-openings");

let currentDataset = null;
let currentView = null;
let currentSort = { key: "date", direction: "desc" };
let currentFilters = { preset: "all", startDate: "", endDate: "", timeClass: "all" };
let currentRatingMode = "all";
let selectedLossGameId = null;

const RESULT_MAP = new Map([
  ["win", { category: "win", label: "Win" }],
  ["agreed", { category: "draw", label: "Draw by agreement" }],
  ["stalemate", { category: "draw", label: "Draw by stalemate" }],
  ["repetition", { category: "draw", label: "Draw by repetition" }],
  ["timevsinsufficient", { category: "draw", label: "Draw on time vs insufficient material" }],
  ["insufficient", { category: "draw", label: "Draw by insufficient material" }],
  ["50move", { category: "draw", label: "Draw by 50-move rule" }],
  ["abandoned", { category: "loss", label: "Loss by abandonment" }],
  ["checkmated", { category: "loss", label: "Loss by checkmate" }],
  ["timeout", { category: "loss", label: "Loss on time" }],
  ["resigned", { category: "loss", label: "Loss by resignation" }],
  ["lose", { category: "loss", label: "Loss" }],
  ["kingofthehill", { category: "loss", label: "Loss in variant finish" }],
  ["threecheck", { category: "loss", label: "Loss in variant finish" }],
  ["bughousepartnerlose", { category: "loss", label: "Loss with partner result" }],
  ["noresult", { category: "draw", label: "No result" }],
  ["unknown", { category: "draw", label: "Unknown result" }],
]);

dailyTableHead.addEventListener("click", (event) => {
  const button = event.target.closest("[data-sort-key]");
  if (!button || !currentView) {
    return;
  }
  const { sortKey } = button.dataset;
  if (currentSort.key === sortKey) {
    currentSort.direction = currentSort.direction === "asc" ? "desc" : "asc";
  } else {
    currentSort = { key: sortKey, direction: sortKey === "date" ? "desc" : "desc" };
  }
  renderDailyTable(currentView.dailyStats, currentView.timeClassColumns);
});

presetButtons.addEventListener("click", (event) => {
  const button = event.target.closest("[data-preset]");
  if (!button || !currentDataset) {
    return;
  }
  currentFilters.preset = button.dataset.preset;
  syncFilterInputsFromPreset();
  applyCurrentFilters();
});

applyFiltersButton.addEventListener("click", () => {
  if (!currentDataset) {
    return;
  }
  currentFilters = {
    preset: "custom",
    startDate: startDateInput.value,
    endDate: endDateInput.value,
    timeClass: timeClassSelect.value,
  };
  applyCurrentFilters();
});

resetFiltersButton.addEventListener("click", () => {
  if (!currentDataset) {
    return;
  }
  currentFilters = { preset: "all", startDate: "", endDate: "", timeClass: "all" };
  syncFilterControls();
  applyCurrentFilters();
});

ratingModeButtons.addEventListener("click", (event) => {
  const button = event.target.closest("[data-rating-mode]");
  if (!button || !currentView) {
    return;
  }
  currentRatingMode = button.dataset.ratingMode;
  syncRatingModeButtons();
  renderRatingChart(currentView.ratingSeries[currentRatingMode], currentRatingMode);
});

donutGrid.addEventListener("mousemove", handleTooltipMove);
donutGrid.addEventListener("mouseleave", hideTooltip);
ratingChart.addEventListener("mousemove", handleTooltipMove);
ratingChart.addEventListener("mouseleave", hideTooltip);

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const username = usernameInput.value.trim().toLowerCase();
  if (!username) {
    setStatus("Please enter a Chess.com username.");
    return;
  }

  setLoadingState(true);
  setStatus(`Loading archives for ${username}...`);

  try {
    const profile = await fetchPlayerProfile(username);
    const archives = await fetchArchives(username);
    if (!archives.length) {
      throw new Error("No public archives were found for this player.");
    }

    setStatus(`Found ${archives.length} archive month(s). Loading all games...`);
    const games = await fetchAllGames(archives);
    if (!games.length) {
      throw new Error("No games were found in the public archives for this player.");
    }

    setStatus(`Processing ${games.length} games...`);
    await yieldToBrowser();
    currentDataset = await buildDataset(games, username);
    renderHeroProfile(profile, username);
    currentFilters = { preset: "all", startDate: "", endDate: "", timeClass: "all" };
    currentRatingMode = "all";
    configureFilters(currentDataset);
    await applyCurrentFilters();
    setStatus(`Loaded ${currentDataset.games.length} games for ${currentDataset.username}.`);
  } catch (error) {
    clearDashboard();
    setStatus(error.message || "Something went wrong while loading the dashboard.", true);
  } finally {
    setLoadingState(false);
  }
});

async function fetchArchives(username) {
  const response = await fetch(`${API_BASE}/${encodeURIComponent(username)}/games/archives`);
  if (!response.ok) {
    if (response.status === 404) {
      throw new Error("That username was not found on Chess.com.");
    }
    throw new Error("Could not load archive list from Chess.com.");
  }
  const data = await response.json();
  return data.archives || [];
}

async function fetchPlayerProfile(username) {
  const response = await fetch(`${API_BASE}/${encodeURIComponent(username)}`);
  if (!response.ok) {
    if (response.status === 404) {
      throw new Error("That username was not found on Chess.com.");
    }
    throw new Error("Could not load player profile from Chess.com.");
  }
  return response.json();
}

async function fetchAllGames(archives) {
  const allGames = [];

  for (let index = archives.length - 1; index >= 0; index -= 1) {
    const archiveUrl = archives[index];
    const archiveNumber = archives.length - index;
    setStatus(`Loading archive ${archiveNumber} of ${archives.length}...`);

    const data = await fetchJsonWithTimeout(
      archiveUrl,
      `Archive ${archiveNumber} timed out while loading.`,
    );

    const archiveGames = data.games || [];
    allGames.push(...archiveGames);
  }

  return allGames.sort((left, right) => Number(right.end_time || right.start_time || 0) - Number(left.end_time || left.start_time || 0));
}

async function fetchJsonWithTimeout(url, timeoutMessage, timeoutMs = 20000) {
  let response;

  try {
    response = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new Error(timeoutMessage);
    }
    throw error;
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error("Received an invalid response while loading Chess.com data.");
  }

  if (!response.ok) {
    throw new Error(payload?.error || `Request failed with status ${response.status}.`);
  }

  return payload;
}

async function buildDataset(games, username) {
  const normalizedGames = [];

  for (let index = 0; index < games.length; index += 1) {
    const normalized = normalizeGame(games[index], username);
    if (normalized) {
      normalizedGames.push(normalized);
    }

    if ((index + 1) % 100 === 0) {
      setStatus(`Processing games ${index + 1} of ${games.length}...`);
      await yieldToBrowser();
    }
  }

  normalizedGames.sort((left, right) => right.endTime - left.endTime);

  const timeClassColumns = [...new Set(normalizedGames.map((game) => game.timeClass))].sort(sortTimeClasses);
  const dateKeys = normalizedGames.map((game) => game.dateKey);

  return {
    username,
    games: normalizedGames,
    timeClassColumns,
    minDate: dateKeys[dateKeys.length - 1] || "",
    maxDate: dateKeys[0] || "",
  };
}

function normalizeGame(game, username) {
  const whiteUsername = game.white?.username?.toLowerCase();
  const blackUsername = game.black?.username?.toLowerCase();

  let player;
  let opponent;
  let color;

  if (whiteUsername === username) {
    player = game.white;
    opponent = game.black;
    color = "White";
  } else if (blackUsername === username) {
    player = game.black;
    opponent = game.white;
    color = "Black";
  } else {
    return null;
  }

  const result = describeResult(player.result);
  const opponentResult = describeResult(opponent?.result || "unknown");
  const endTime = Number(game.end_time || game.start_time || 0) * 1000;
  const date = new Date(endTime);
  const headers = parsePgnHeaders(game.pgn || "");
  const pgnMoves = parsePgnMoves(game.pgn || "");

  return {
    id: buildGameId(game, username, endTime),
    color,
    opponent: opponent?.username || "Unknown",
    timeControl: game.time_control || "Unknown",
    timeClass: game.time_class || "unknown",
    endTime,
    durationSeconds: getGameDurationSeconds(game, headers),
    endLabel: formatDateTime(date),
    dateKey: formatDateKey(date),
    weekday: date.getDay(),
    hour: date.getHours(),
    url: game.url || "",
    pgnMoves,
    result,
    winReason: result.category === "win" ? deriveWinReason(opponentResult.label) : "",
    rating: Number(player.rating || 0) || null,
    openingName: headers.Opening || headers.ECOUrl?.split("/").pop()?.replace(/-/g, " ") || "Unknown opening",
    openingCode: headers.ECO || "",
  };
}

async function buildView(dataset, filters) {
  const filteredGames = [];

  for (let index = 0; index < dataset.games.length; index += 1) {
    const game = dataset.games[index];
    if (matchesFilters(game, filters)) {
      filteredGames.push(game);
    }

    if ((index + 1) % 200 === 0) {
      setStatus(`Filtering games ${index + 1} of ${dataset.games.length}...`);
      await yieldToBrowser();
    }
  }

  const timeClassColumns = dataset.timeClassColumns;
  const summary = {
    totalGames: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    daysPlayed: 0,
    winningDays: 0,
    bestDay: null,
    winBreakdown: new Map(),
    lossBreakdown: new Map(),
  };
  const dailyMap = new Map();
  const resultReasons = new Map();

  filteredGames.forEach((game) => {
    summary.totalGames += 1;
    summary[RESULT_KEYS[game.result.category]] += 1;
    resultReasons.set(game.result.label, (resultReasons.get(game.result.label) || 0) + 1);

    if (game.result.category === "win") {
      summary.winBreakdown.set(game.winReason, (summary.winBreakdown.get(game.winReason) || 0) + 1);
    }
    if (game.result.category === "loss") {
      summary.lossBreakdown.set(game.result.label, (summary.lossBreakdown.get(game.result.label) || 0) + 1);
    }

    if (!dailyMap.has(game.dateKey)) {
      dailyMap.set(game.dateKey, {
        date: game.dateKey,
        games: 0,
        wins: 0,
        losses: 0,
        draws: 0,
        totalTime: 0,
        timedGames: 0,
        timeClasses: {},
      });
    }

    const day = dailyMap.get(game.dateKey);
    day.games += 1;
    if (game.timeClass !== "daily" && game.durationSeconds !== null && Number.isFinite(game.durationSeconds)) {
      day.totalTime += game.durationSeconds;
      day.timedGames += 1;
    }
    day[RESULT_KEYS[game.result.category]] += 1;
    day.timeClasses[game.timeClass] = (day.timeClasses[game.timeClass] || 0) + 1;
  });

  const dailyStats = [...dailyMap.values()]
    .sort((left, right) => right.date.localeCompare(left.date))
    .map((day) => ({
      ...day,
      winRate: day.games ? Math.round((day.wins / day.games) * 100) : 0,
      timeClassCounts: timeClassColumns.reduce((accumulator, timeClass) => {
        accumulator[timeClass] = day.timeClasses[timeClass] || 0;
        return accumulator;
      }, {}),
    }));

  summary.daysPlayed = dailyStats.length;
  summary.winningDays = dailyStats.filter((day) => day.wins > day.losses).length;
  summary.bestDay = dailyStats.reduce((best, current) => {
    if (!best) return current;
    if (current.wins > best.wins) return current;
    if (current.wins === best.wins && current.winRate > best.winRate) return current;
    if (current.wins === best.wins && current.winRate === best.winRate && current.games > best.games) {
      return current;
    }
    return best;
  }, null);

  return {
    username: dataset.username,
    summary,
    dailyStats,
    timeClassColumns,
    donutGroups: buildDonutGroups(filteredGames),
    finishReasons: [...resultReasons.entries()]
      .sort((left, right) => right[1] - left[1])
      .map(([label, count]) => ({ label, count })),
    recentGames: filteredGames.slice(0, 20),
    recentLosses: filteredGames.filter((game) => game.result.category === "loss").slice(0, 8),
    ratingSeries: {
      all: buildRatingSeries(filteredGames),
      white: buildRatingSeries(filteredGames.filter((game) => game.color === "White")),
      black: buildRatingSeries(filteredGames.filter((game) => game.color === "Black")),
    },
    heatmap: buildHeatmap(filteredGames),
    openings: buildOpenings(filteredGames),
    streaks: buildStreaks(filteredGames),
    rangeLabel: buildRangeLabel(filteredGames, filters),
  };
}

function renderDashboard(view) {
  currentView = view;
  syncRatingModeButtons();
  renderDonutGroups(view.donutGroups);
  renderSummary(view.summary);
  renderStreaks(view.streaks);
  renderRatingChart(view.ratingSeries[currentRatingMode], currentRatingMode);
  renderFinishBreakdown(view.finishReasons);
  renderHeatmap(view.heatmap);
  renderDailyTable(view.dailyStats, view.timeClassColumns);
  renderRecentGames(view.recentGames);
  renderLossReview(view.recentLosses);
  renderOpenings(view.openings);
  rangeLabel.textContent = view.rangeLabel;
}

function clearDashboard() {
  currentDataset = null;
  currentView = null;
  filtersPanel.hidden = true;
  renderHeroProfile(null, "balamurugan");
  donutGrid.innerHTML = `<div class="empty-cell">Overview charts will appear here.</div>`;
  summaryGrid.innerHTML = "";
  streakGrid.innerHTML = "";
  ratingSummary.textContent = "Load a player to see rating history.";
  ratingChart.className = "rating-chart empty-state";
  ratingChart.textContent = "Rating history will appear here.";
  finishBreakdown.className = "finish-breakdown empty-state";
  finishBreakdown.textContent = "Result reason counts will appear here.";
  heatmapSummary.textContent = "Load a player to see when they play best.";
  weekdayHeatmap.innerHTML = `<div class="empty-cell">Weekday heatmap will appear here.</div>`;
  hourHeatmap.innerHTML = `<div class="empty-cell">Hour heatmap will appear here.</div>`;
  whiteOpenings.innerHTML = `<div class="empty-cell">White opening breakdown will appear here.</div>`;
  blackOpenings.innerHTML = `<div class="empty-cell">Black opening breakdown will appear here.</div>`;
  dailyTableHead.innerHTML = `
    <tr>
      <th>Date</th>
      <th>Games</th>
      <th>Total time</th>
      <th>Wins</th>
      <th>Losses</th>
      <th>Draws</th>
      <th>Win rate</th>
    </tr>
  `;
  dailyTableBody.innerHTML = `<tr><td colspan="7" class="empty-cell">No results to show.</td></tr>`;
  recentGames.className = "recent-games empty-state";
  recentGames.textContent = "Recent games will appear here.";
  lossReviewList.innerHTML = `<div class="empty-cell">Recent losses will appear here.</div>`;
  lossReviewDetail.innerHTML = `<div class="empty-cell">Select a lost game to review it.</div>`;
  rangeLabel.textContent = "Click any column header to sort";
  hideTooltip();
}

function renderDonutGroups(groups) {
  donutGrid.innerHTML = groups.map((group) => renderDonutCard(group)).join("");
}

function renderDonutCard(group) {
  const radius = 78;
  const circumference = 2 * Math.PI * radius;
  let accumulated = 0;
  const circles = group.segments
    .map((segment) => {
      const ratio = group.total ? segment.value / group.total : 0;
      const length = ratio * circumference;
      const markup = `<circle class="donut-segment" cx="110" cy="110" r="${radius}" fill="none" stroke="${segment.color}" stroke-width="28" stroke-dasharray="${length} ${circumference}" stroke-dashoffset="${-accumulated}" data-tooltip="${segment.label}: ${segment.value} games (${percentageNumber(segment.value, group.total)}%) in ${group.title}"></circle>`;
      accumulated += length;
      return markup;
    })
    .join("");

  return `
    <article class="donut-card">
      <p class="donut-title">${group.title}</p>
      <div class="donut-shell">
        <svg viewBox="0 0 220 220" aria-hidden="true">
          <circle cx="110" cy="110" r="${radius}" fill="none" stroke="rgba(31, 27, 22, 0.08)" stroke-width="28"></circle>
          ${circles}
        </svg>
        <div class="donut-center">
          <div>
            <span class="metric-label">${group.centerLabel}</span>
            <strong>${group.total}</strong>
          </div>
        </div>
      </div>
      <div class="donut-legend">
        ${group.segments
          .map(
            (segment) => `
              <div class="donut-legend-item">
                <span class="donut-legend-label">
                  <span class="legend-dot" style="background:${segment.color}"></span>
                  ${segment.label}
                </span>
                <span data-tooltip="${segment.label}: ${segment.value} games (${percentageNumber(segment.value, group.total)}%) in ${group.title}">${segment.value} • ${percentageNumber(segment.value, group.total)}%</span>
              </div>
            `,
          )
          .join("")}
      </div>
    </article>
  `;
}

function renderSummary(summary) {
  const cards = [
    {
      label: "Wins",
      value: summary.wins,
      subtext: percentage(summary.wins, summary.totalGames),
      breakdown: summarizeBreakdown(summary.winBreakdown),
    },
    {
      label: "Losses",
      value: summary.losses,
      subtext: percentage(summary.losses, summary.totalGames),
      breakdown: summarizeBreakdown(summary.lossBreakdown),
    },
    { label: "Draws", value: summary.draws, subtext: percentage(summary.draws, summary.totalGames) },
    {
      label: "Best day",
      value: summary.bestDay ? summary.bestDay.date : "-",
      subtext: summary.bestDay
        ? `${summary.bestDay.wins} wins in ${summary.bestDay.games} games • ${summary.bestDay.winRate}% win rate`
        : "No best day",
    },
  ];

  summaryGrid.innerHTML = cards
    .map(
      (card) => `
        <article class="metric-card">
          <p class="metric-label">${card.label}</p>
          <p class="metric-value">${card.value}</p>
          <p class="metric-subtext">${card.subtext}</p>
          ${
            card.breakdown
              ? `<div class="metric-breakdown">${card.breakdown
                  .map(
                    (item) => `
                      <div class="metric-breakdown-line">
                        <span>${item.label}</span>
                        <strong>${item.count}</strong>
                      </div>
                    `,
                  )
                  .join("")}</div>`
              : ""
          }
        </article>
      `,
    )
    .join("");
}

function renderStreaks(streaks) {
  const cards = [
    {
      label: "Longest daily-play streak",
      value: streaks.longestDailyPlayStreak,
      subtext: streaks.longestDailyPlayRange
        ? `${streaks.longestDailyPlayRange.start} to ${streaks.longestDailyPlayRange.end}`
        : "Consecutive dates with at least one game",
    },
    {
      label: "Active daily-play streak",
      value: streaks.activeDailyPlayStreak,
      subtext: "Current consecutive dates in this filter",
    },
    {
      label: "Longest win streak",
      value: streaks.longestWinStreak,
      subtext: "Consecutive wins by game order",
    },
    {
      label: "Active win streak",
      value: streaks.activeWinStreak,
      subtext: "Current consecutive wins at the end of the filter",
    },
  ];

  streakGrid.innerHTML = cards
    .map(
      (card) => `
        <article class="metric-card">
          <p class="metric-label">${card.label}</p>
          <p class="metric-value">${card.value}</p>
          <p class="metric-subtext">${card.subtext}</p>
        </article>
      `,
    )
    .join("");
}

function renderRatingChart(series, mode) {
  if (!series.length) {
    ratingSummary.textContent = `No ${mode} rating data in this filter.`;
    ratingChart.className = "rating-chart empty-state";
    ratingChart.textContent = "Rating history will appear here.";
    return;
  }

  ratingChart.className = "rating-chart";
  ratingSummary.textContent = `Latest ${mode} rating: ${series[series.length - 1].rating}`;

  const width = 1120;
  const height = 340;
  const padding = { top: 24, right: 60, bottom: 52, left: 60 };
  const minRating = Math.min(...series.map((point) => point.rating));
  const maxRating = Math.max(...series.map((point) => point.rating));
  const maxGames = Math.max(...series.map((point) => point.games));
  const xStep = series.length > 1 ? (width - padding.left - padding.right) / (series.length - 1) : 0;

  const yForRating = (rating) => {
    if (maxRating === minRating) {
      return (height - padding.bottom + padding.top) / 2;
    }
    const ratio = (rating - minRating) / (maxRating - minRating);
    return height - padding.bottom - ratio * (height - padding.top - padding.bottom);
  };

  const barWidth = Math.max(6, (width - padding.left - padding.right) / Math.max(series.length * 1.7, 14));
  const path = series
    .map((point, index) => `${index === 0 ? "M" : "L"} ${padding.left + xStep * index} ${yForRating(point.rating)}`)
    .join(" ");
  const bars = series
    .map((point, index) => {
      const x = padding.left + xStep * index - barWidth / 2;
      const heightRatio = maxGames ? point.games / maxGames : 0;
      const barHeight = heightRatio * (height - padding.top - padding.bottom);
      const y = height - padding.bottom - barHeight;
      return `<rect x="${x}" y="${y}" width="${barWidth}" height="${barHeight}"></rect>`;
    })
    .join("");
  const points = series
    .map((point, index) => {
      const x = padding.left + xStep * index;
      const y = yForRating(point.rating);
      const tooltip = `${point.date}: rating ${point.rating}, ${point.games} games`;
      return `<circle class="rating-point" cx="${x}" cy="${y}" r="10" data-tooltip="${tooltip}"></circle>`;
    })
    .join("");
  const xLabels = buildSparseLabels(series, 6)
    .map(
      (point) =>
        `<text x="${padding.left + xStep * point.index}" y="${height - 14}" text-anchor="middle" class="chart-label">${point.label}</text>`,
    )
    .join("");

  ratingChart.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Rating trend chart">
      <line x1="${padding.left}" y1="${height - padding.bottom}" x2="${width - padding.right}" y2="${height - padding.bottom}" class="rating-axis"></line>
      <line x1="${padding.left}" y1="${padding.top}" x2="${padding.left}" y2="${height - padding.bottom}" class="rating-axis"></line>
      <g class="rating-bars">${bars}</g>
      <path d="${path}" class="rating-line"></path>
      <g>${points}</g>
      <text x="${padding.left}" y="${padding.top - 6}" class="chart-label">Rating</text>
      <text x="${width - padding.right}" y="${padding.top - 6}" text-anchor="end" class="chart-label">Games/day</text>
      ${xLabels}
    </svg>
  `;
}

function renderFinishBreakdown(finishReasons) {
  if (!finishReasons.length) {
    finishBreakdown.className = "finish-breakdown empty-state";
    finishBreakdown.textContent = "No finish reasons found.";
    return;
  }
  finishBreakdown.className = "finish-breakdown";
  finishBreakdown.innerHTML = finishReasons
    .slice(0, 12)
    .map((reason) => `<span class="reason-chip">${reason.label}<strong>${reason.count}</strong></span>`)
    .join("");
}

function renderHeatmap(heatmap) {
  const weekdayMax = Math.max(1, ...heatmap.weekdayCounts.map((cell) => cell.games));
  const hourMax = Math.max(1, ...heatmap.hourCounts.map((cell) => cell.games));
  heatmapSummary.textContent =
    heatmap.bestWeekday.games || heatmap.bestHour.games
      ? `Most active weekday: ${WEEKDAY_LABELS[heatmap.bestWeekday.index]} (${heatmap.bestWeekday.games} games). Most active hour: ${formatHour(heatmap.bestHour.index)} (${heatmap.bestHour.games} games).`
      : "No games in this filter.";

  weekdayHeatmap.innerHTML = heatmap.weekdayCounts
    .map((cell, index) => renderHeatCell(WEEKDAY_LABELS[index], cell, weekdayMax))
    .join("");
  hourHeatmap.innerHTML = heatmap.hourCounts
    .map((cell, index) => renderHeatCell(formatHour(index), cell, hourMax))
    .join("");
}

function renderHeatCell(label, cell, maxGames) {
  const intensity = cell.games ? cell.games / maxGames : 0;
  return `
    <div class="heat-cell" style="--heat-opacity:${0.12 + intensity * 0.88}" title="${label}: ${cell.games} games, ${cell.wins} wins">
      <span class="heat-label">${label}</span>
      <strong>${cell.games}</strong>
      <small>${cell.wins} wins</small>
    </div>
  `;
}

function renderDailyTable(dailyStats, timeClassColumns) {
  const columns = [
    { key: "date", label: "Date" },
    { key: "games", label: "Games" },
    { key: "totalTime", label: "Total time" },
    { key: "wins", label: "Wins" },
    { key: "losses", label: "Losses" },
    { key: "draws", label: "Draws" },
    ...timeClassColumns.map((timeClass) => ({ key: `timeClass:${timeClass}`, label: humanizeText(timeClass) })),
    { key: "winRate", label: "Win rate" },
  ];

  dailyTableHead.innerHTML = `
    <tr>
      ${columns
        .map((column) => {
          const active = currentSort.key === column.key;
          const arrow = active ? (currentSort.direction === "asc" ? "↑" : "↓") : "";
          return `
            <th>
              <button type="button" class="sort-button${active ? " active" : ""}" data-sort-key="${column.key}">
                <span>${column.label}</span>
                <span class="sort-arrow">${arrow}</span>
              </button>
            </th>
          `;
        })
        .join("")}
    </tr>
  `;

  const sortedStats = [...dailyStats].sort((left, right) => compareRows(left, right, currentSort));
  dailyTableBody.innerHTML = sortedStats.length
    ? sortedStats
        .map(
          (day) => `
            <tr>
              <td>${day.date}</td>
              <td>${day.games}</td>
              <td title="${day.timedGames} of ${day.games - (day.timeClasses.daily || 0)} live games have duration data. Daily games are excluded because their elapsed time includes time between moves.">${day.timedGames ? formatDuration(day.totalTime) : day.games === (day.timeClasses.daily || 0) ? "N/A (Daily only)" : "Unavailable"}${day.timedGames && day.timedGames < day.games - (day.timeClasses.daily || 0) ? " (partial)" : ""}</td>
              <td>${day.wins}</td>
              <td>${day.losses}</td>
              <td>${day.draws}</td>
              ${timeClassColumns.map((timeClass) => `<td>${day.timeClassCounts[timeClass] || 0}</td>`).join("")}
              <td>${day.winRate}%</td>
            </tr>
          `,
        )
        .join("")
    : `<tr><td colspan="${columns.length}" class="empty-cell">No results in this filter.</td></tr>`;
}

function renderRecentGames(games) {
  if (!games.length) {
    recentGames.className = "recent-games empty-state";
    recentGames.textContent = "No recent games in this filter.";
    return;
  }
  recentGames.className = "recent-games";
  recentGames.innerHTML = games
    .map(
      (game) => `
        <article class="game-card ${game.result.category}">
          <div class="game-result-column">
            <span class="result-pill ${game.result.category}">${game.result.category}</span>
            <span class="reason-badge ${game.result.category}">${game.result.label}</span>
          </div>
          <div class="game-main">
            <p class="game-title">${game.color} vs ${game.opponent}</p>
            <p class="game-meta">${humanizeText(game.timeClass)} • ${game.timeControl} • ${game.openingName}</p>
          </div>
          <div class="game-date">${game.endLabel}</div>
        </article>
      `,
    )
    .join("");
}

function renderLossReview(losses) {
  if (!lossReviewList || !lossReviewDetail) {
    return;
  }

  if (!losses.length) {
    selectedLossGameId = null;
    lossReviewList.innerHTML = `<div class="empty-cell">No losses in this filter.</div>`;
    lossReviewDetail.innerHTML = `<div class="empty-cell">Select a lost game to review it.</div>`;
    return;
  }

  if (!selectedLossGameId || !losses.some((game) => game.id === selectedLossGameId)) {
    selectedLossGameId = losses[0].id;
  }

  lossReviewList.innerHTML = losses
    .map(
      (game) => `
        <button type="button" class="review-loss-card${game.id === selectedLossGameId ? " active" : ""}" data-loss-id="${game.id}">
          <div class="review-loss-title">${game.color} vs ${game.opponent}</div>
          <div class="review-loss-meta">${game.result.label} • ${humanizeText(game.timeClass)} • ${game.endLabel}</div>
          <div class="review-loss-submeta">${game.openingName}</div>
        </button>
      `,
    )
    .join("");

  const selectedGame = losses.find((game) => game.id === selectedLossGameId) || losses[0];
  renderLossReviewDetail(selectedGame);

  lossReviewList.querySelectorAll("[data-loss-id]").forEach((button) => {
    button.addEventListener("click", () => {
      selectedLossGameId = button.dataset.lossId;
      renderLossReview(losses);
    });
  });
}

function renderLossReviewDetail(game) {
  if (!lossReviewDetail) {
    return;
  }

  const moveRows = buildMoveRows(game.pgnMoves, game.color);

  lossReviewDetail.innerHTML = `
    <div class="review-header">
      <div>
        <h3>${game.color} vs ${game.opponent}</h3>
        <p class="review-pgn-meta">${game.endLabel} • ${game.result.label} • ${humanizeText(game.timeClass)} • ${game.timeControl}</p>
      </div>
      <div class="review-actions">
        ${game.url ? `<a class="review-link" href="${game.url}" target="_blank" rel="noreferrer">Open on Chess.com</a>` : ""}
      </div>
    </div>
    <div class="review-grid">
      <div class="review-stat">
        <div class="review-stat-label">Opening</div>
        <div class="review-stat-value">${game.openingName}</div>
      </div>
      <div class="review-stat">
        <div class="review-stat-label">ECO</div>
        <div class="review-stat-value">${game.openingCode || "N/A"}</div>
      </div>
      <div class="review-stat">
        <div class="review-stat-label">Your Color</div>
        <div class="review-stat-value">${game.color}</div>
      </div>
      <div class="review-stat">
        <div class="review-stat-label">Moves</div>
        <div class="review-stat-value">${game.pgnMoves.length}</div>
      </div>
    </div>
    <div class="review-box review-analysis-pending">
      <div class="review-box-title">Engine Review Slot</div>
      <p class="review-analysis-note">This game is ready for move-by-move analysis. The next backend step is to run Stockfish on this PGN and return the exact mistake move, the better move, and the evaluation swing for each critical position.</p>
    </div>
    <div class="review-box">
      <div class="review-box-title">Move List</div>
      <div class="move-list">
        ${moveRows.length ? moveRows.join("") : `<div class="empty-cell">No PGN moves found for this game.</div>`}
      </div>
    </div>
  `;
}

function buildMoveRows(moves, playerColor) {
  const rows = [];
  for (let index = 0; index < moves.length; index += 2) {
    const whiteMove = moves[index] || "";
    const blackMove = moves[index + 1] || "";
    const moveNumber = index / 2 + 1;
    rows.push(`
      <div class="move-row">
        <div class="move-number">${moveNumber}.</div>
        <div class="move-cell ${playerColor === "White" ? "player-move" : "opponent-move"}">${whiteMove || "-"}</div>
        <div class="move-cell ${playerColor === "Black" ? "player-move" : "opponent-move"}">${blackMove || "-"}</div>
      </div>
    `);
  }
  return rows;
}

function renderOpenings(openings) {
  whiteOpenings.innerHTML = renderOpeningList(openings.white, "No white openings in this filter.");
  blackOpenings.innerHTML = renderOpeningList(openings.black, "No black openings in this filter.");
}

function renderOpeningList(openings, emptyText) {
  if (!openings.length) {
    return `<div class="empty-cell">${emptyText}</div>`;
  }
  return openings
    .map(
      (opening) => `
        <article class="opening-card${opening.isBest ? " best-opening" : ""}">
          <div>
            <p class="opening-title">${opening.name}</p>
            ${opening.code ? `<p class="opening-code">ECO ${opening.code}</p>` : ""}
            <p class="opening-meta">${opening.games} games • ${opening.winRate}% win rate</p>
          </div>
          <div class="opening-stats">
            <span>${opening.wins}W</span>
            <span>${opening.losses}L</span>
            <span>${opening.draws}D</span>
          </div>
        </article>
      `,
    )
    .join("");
}

function configureFilters(dataset) {
  filtersPanel.hidden = false;
  syncFilterControls();
  startDateInput.min = dataset.minDate;
  startDateInput.max = dataset.maxDate;
  endDateInput.min = dataset.minDate;
  endDateInput.max = dataset.maxDate;
  timeClassSelect.innerHTML = [
    `<option value="all">All time classes</option>`,
    ...dataset.timeClassColumns.map((timeClass) => `<option value="${timeClass}">${humanizeText(timeClass)}</option>`),
  ].join("");
}

function syncRatingModeButtons() {
  ratingModeButtons.querySelectorAll("[data-rating-mode]").forEach((button) => {
    button.classList.toggle("active", button.dataset.ratingMode === currentRatingMode);
  });
}

function syncFilterControls() {
  syncFilterInputsFromPreset();
  timeClassSelect.value = currentFilters.timeClass;
  presetButtons.querySelectorAll("[data-preset]").forEach((button) => {
    button.classList.toggle("active", button.dataset.preset === currentFilters.preset);
  });
}

function syncFilterInputsFromPreset() {
  if (!currentDataset) {
    return;
  }
  const { minDate, maxDate } = currentDataset;
  const maxDateObject = parseDateKey(maxDate);

  if (currentFilters.preset === "all") {
    currentFilters.startDate = "";
    currentFilters.endDate = "";
  } else if (currentFilters.preset === "week") {
    currentFilters.endDate = maxDate;
    currentFilters.startDate = formatDateKey(addDays(maxDateObject, -6));
  } else if (currentFilters.preset === "month") {
    currentFilters.endDate = maxDate;
    currentFilters.startDate = formatDateKey(addDays(maxDateObject, -(MONTH_PRESET_DAYS - 1)));
  }

  if (currentFilters.startDate && currentFilters.startDate < minDate) {
    currentFilters.startDate = minDate;
  }
  if (currentFilters.endDate && currentFilters.endDate > maxDate) {
    currentFilters.endDate = maxDate;
  }

  startDateInput.value = currentFilters.startDate;
  endDateInput.value = currentFilters.endDate;
}

async function applyCurrentFilters() {
  if (!currentDataset) {
    return;
  }
  syncFilterControls();
  setStatus("Building dashboard view...");
  await yieldToBrowser();
  const view = await buildView(currentDataset, currentFilters);
  renderDashboard(view);
}

function matchesFilters(game, filters) {
  if (filters.timeClass !== "all" && game.timeClass !== filters.timeClass) {
    return false;
  }
  if (filters.startDate && game.dateKey < filters.startDate) {
    return false;
  }
  if (filters.endDate && game.dateKey > filters.endDate) {
    return false;
  }
  return true;
}

function buildDonutGroups(games) {
  return [
    buildResultGroup("Total", games),
    buildResultGroup("White", games.filter((game) => game.color === "White")),
    buildResultGroup("Black", games.filter((game) => game.color === "Black")),
  ];
}

function buildResultGroup(title, games) {
  const wins = games.filter((game) => game.result.category === "win").length;
  const losses = games.filter((game) => game.result.category === "loss").length;
  const draws = games.filter((game) => game.result.category === "draw").length;
  return {
    title,
    centerLabel: "Games",
    total: games.length,
    segments: [
      { label: "Wins", value: wins, color: "#6dff00" },
      { label: "Losses", value: losses, color: "#bf560d" },
      { label: "Draws", value: draws, color: "#f2ede4" },
    ],
  };
}

function buildRatingSeries(games) {
  const byDate = new Map();
  [...games]
    .sort((left, right) => left.endTime - right.endTime)
    .forEach((game) => {
      if (!game.rating) {
        return;
      }
      if (!byDate.has(game.dateKey)) {
        byDate.set(game.dateKey, { date: game.dateKey, rating: game.rating, games: 0 });
      }
      const day = byDate.get(game.dateKey);
      day.rating = game.rating;
      day.games += 1;
    });
  return [...byDate.values()];
}

function buildHeatmap(games) {
  const weekdayCounts = Array.from({ length: 7 }, () => ({ games: 0, wins: 0 }));
  const hourCounts = Array.from({ length: 24 }, () => ({ games: 0, wins: 0 }));
  games.forEach((game) => {
    weekdayCounts[game.weekday].games += 1;
    hourCounts[game.hour].games += 1;
    if (game.result.category === "win") {
      weekdayCounts[game.weekday].wins += 1;
      hourCounts[game.hour].wins += 1;
    }
  });
  return {
    weekdayCounts,
    hourCounts,
    bestWeekday: weekdayCounts.reduce(
      (best, current, index) => (current.games > best.games ? { index, ...current } : best),
      { index: 0, games: 0, wins: 0 },
    ),
    bestHour: hourCounts.reduce(
      (best, current, index) => (current.games > best.games ? { index, ...current } : best),
      { index: 0, games: 0, wins: 0 },
    ),
  };
}

function buildOpenings(games) {
  return {
    white: markBestOpening(aggregateOpenings(games.filter((game) => game.color === "White"))),
    black: markBestOpening(aggregateOpenings(games.filter((game) => game.color === "Black"))),
  };
}

function aggregateOpenings(games) {
  const openings = new Map();
  games.forEach((game) => {
    const key = `${game.openingCode}|${game.openingName}`;
    if (!openings.has(key)) {
      openings.set(key, {
        code: game.openingCode,
        name: game.openingName,
        games: 0,
        wins: 0,
        losses: 0,
        draws: 0,
      });
    }
    const opening = openings.get(key);
    opening.games += 1;
    opening[RESULT_KEYS[game.result.category]] += 1;
  });

  return [...openings.values()]
    .map((opening) => ({
      ...opening,
      winRate: opening.games ? Math.round((opening.wins / opening.games) * 100) : 0,
    }))
    .sort((left, right) => {
      if (right.games !== left.games) return right.games - left.games;
      return right.winRate - left.winRate;
    })
    .slice(0, 8);
}

function markBestOpening(openings) {
  if (!openings.length) {
    return openings;
  }

  const eligible = openings.filter((opening) => opening.games >= 3);
  const best = (eligible.length ? eligible : openings).reduce((currentBest, opening) => {
    if (!currentBest) {
      return opening;
    }
    if (opening.winRate > currentBest.winRate) {
      return opening;
    }
    if (opening.winRate === currentBest.winRate && opening.games > currentBest.games) {
      return opening;
    }
    return currentBest;
  }, null);

  return openings.map((opening) => ({
    ...opening,
    isBest: best ? opening.name === best.name && opening.code === best.code : false,
  }));
}

function buildStreaks(games) {
  const chronological = [...games].sort((left, right) => left.endTime - right.endTime);
  const playedDates = [...new Set(chronological.map((game) => game.dateKey))];

  let longestDailyPlayStreak = 0;
  let currentDailyPlayStreak = 0;
  let currentStreakStart = null;
  let longestDailyPlayRange = null;
  let previousDate = null;

  playedDates.forEach((dateKey) => {
    const date = parseDateKey(dateKey);
    if (!previousDate) {
      currentDailyPlayStreak = 1;
      currentStreakStart = dateKey;
    } else if (daysBetween(previousDate, date) === 1) {
      currentDailyPlayStreak += 1;
    } else {
      currentDailyPlayStreak = 1;
      currentStreakStart = dateKey;
    }

    if (currentDailyPlayStreak > longestDailyPlayStreak) {
      longestDailyPlayStreak = currentDailyPlayStreak;
      longestDailyPlayRange = { start: currentStreakStart, end: dateKey };
    }
    previousDate = date;
  });

  let longestWinStreak = 0;
  let currentWinStreak = 0;
  chronological.forEach((game) => {
    if (game.result.category === "win") {
      currentWinStreak += 1;
      longestWinStreak = Math.max(longestWinStreak, currentWinStreak);
    } else {
      currentWinStreak = 0;
    }
  });

  return {
    longestDailyPlayStreak,
    longestDailyPlayRange,
    activeDailyPlayStreak: getActiveDailyPlayStreak(playedDates),
    longestWinStreak,
    activeWinStreak: currentWinStreak,
  };
}

function getActiveDailyPlayStreak(playedDates) {
  if (!playedDates.length) {
    return 0;
  }
  let streak = 1;
  for (let index = playedDates.length - 1; index > 0; index -= 1) {
    if (daysBetween(parseDateKey(playedDates[index - 1]), parseDateKey(playedDates[index])) === 1) {
      streak += 1;
    } else {
      break;
    }
  }
  return streak;
}

function buildRangeLabel(games, filters) {
  if (!games.length) {
    return "No games in current filter";
  }
  const latest = games[0].dateKey;
  const oldest = games[games.length - 1].dateKey;
  return `${oldest} to ${latest} • ${filters.timeClass === "all" ? "all classes" : humanizeText(filters.timeClass)}`;
}

function describeResult(resultCode) {
  const normalized = RESULT_MAP.get(resultCode) || {
    category: "draw",
    label: humanizeText(resultCode || "unknown"),
  };
  return {
    code: resultCode || "unknown",
    category: normalized.category,
    label: normalized.label,
  };
}

function getGameDurationSeconds(game, headers) {
  const parseUtc = (date, time) => {
    if (!/^\d{4}\.\d{2}\.\d{2}$/.test(date || "") || !/^\d{2}:\d{2}:\d{2}$/.test(time || "")) return NaN;
    return Date.parse(`${date.replace(/\./g, "-")}T${time}Z`) / 1000;
  };
  const start = Number(game.start_time) > 0
    ? Number(game.start_time)
    : parseUtc(headers.UTCDate, headers.UTCTime);
  const end = Number(game.end_time) > 0
    ? Number(game.end_time)
    : parseUtc(headers.EndDate || headers.UTCDate, headers.EndTime);
  return Number.isFinite(start) && Number.isFinite(end) && end >= start
    ? Math.round(end - start)
    : null;
}

function formatDuration(seconds) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  return [hours ? `${hours}h` : "", hours || minutes ? `${minutes}m` : "", `${remainder}s`].filter(Boolean).join(" ");
}

function parsePgnHeaders(pgn) {
  const headers = {};
  const matches = pgn.matchAll(/\[(\w+)\s+"([^"]*)"\]/g);
  for (const match of matches) {
    headers[match[1]] = match[2];
  }
  return headers;
}

function parsePgnMoves(pgn) {
  const withoutHeaders = pgn.replace(/\[[^\]]*\]\s*/g, " ");
  const withoutComments = withoutHeaders
    .replace(/\{[^}]*\}/g, " ")
    .replace(/\([^)]*\)/g, " ")
    .replace(/\$\d+/g, " ");

  return withoutComments
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .filter((token) => !/^\d+\.(\.\.)?$/.test(token))
    .filter((token) => !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(token));
}

function buildGameId(game, username, endTime) {
  return `${username}-${game.time_class || "unknown"}-${endTime}-${game.url || "game"}`;
}

function deriveWinReason(opponentLabel) {
  if (!opponentLabel) {
    return "Win";
  }
  return opponentLabel.replace(/^Loss by /, "").replace(/^Loss on /, "").replace(/^Loss /, "");
}

function compareRows(left, right, sort) {
  const leftValue = getComparableValue(left, sort.key);
  const rightValue = getComparableValue(right, sort.key);
  if (typeof leftValue === "string" && typeof rightValue === "string") {
    return sort.direction === "asc"
      ? leftValue.localeCompare(rightValue)
      : rightValue.localeCompare(leftValue);
  }
  return sort.direction === "asc" ? leftValue - rightValue : rightValue - leftValue;
}

function getComparableValue(row, key) {
  if (key.startsWith("timeClass:")) {
    return row.timeClassCounts[key.split(":")[1]] || 0;
  }
  return row[key];
}

function summarizeBreakdown(map) {
  return [...map.entries()]
    .sort((left, right) => right[1] - left[1])
    .slice(0, 4)
    .map(([label, count]) => ({ label, count }));
}

function percentage(value, total) {
  if (!total) return "0%";
  return `${Math.round((value / total) * 100)}% of all games`;
}

function percentageNumber(value, total) {
  if (!total) return 0;
  return Math.round((value / total) * 1000) / 10;
}

function sortTimeClasses(left, right) {
  const leftIndex = TIME_CLASS_ORDER.indexOf(left);
  const rightIndex = TIME_CLASS_ORDER.indexOf(right);
  const normalizedLeft = leftIndex === -1 ? Number.MAX_SAFE_INTEGER : leftIndex;
  const normalizedRight = rightIndex === -1 ? Number.MAX_SAFE_INTEGER : rightIndex;
  if (normalizedLeft !== normalizedRight) {
    return normalizedLeft - normalizedRight;
  }
  return left.localeCompare(right);
}

function setLoadingState(isLoading) {
  submitButton.disabled = isLoading;
  submitButton.textContent = isLoading ? "Loading..." : "Load Dashboard";
}

function setStatus(message, isError = false) {
  statusPanel.textContent = message;
  statusPanel.style.color = isError ? "var(--loss)" : "var(--muted)";
}

function renderHeroProfile(profile, fallbackUsername) {
  const username = profile?.name || profile?.username || fallbackUsername;
  const handle = profile?.username || fallbackUsername;
  const avatar = profile?.avatar || "";

  heroUsername.textContent = username;
  heroHandle.textContent = `@${handle}`;

  if (avatar) {
    heroAvatar.classList.remove("placeholder");
    heroAvatar.innerHTML = `<img src="${avatar}" alt="${username} avatar" class="hero-avatar-image" />`;
    return;
  }

  heroAvatar.classList.add("placeholder");
  heroAvatar.textContent = (handle || "?").charAt(0).toUpperCase();
}

function handleTooltipMove(event) {
  const target = event.target.closest("[data-tooltip]");
  if (!target) {
    hideTooltip();
    return;
  }
  chartTooltip.hidden = false;
  chartTooltip.textContent = target.dataset.tooltip;
  chartTooltip.style.left = `${event.clientX + 16}px`;
  chartTooltip.style.top = `${event.clientY + 16}px`;
}

function hideTooltip() {
  chartTooltip.hidden = true;
}

function yieldToBrowser() {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

function formatDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseDateKey(dateKey) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function addDays(date, days) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

function daysBetween(left, right) {
  return Math.round((right - left) / (24 * 60 * 60 * 1000));
}

function formatDateTime(date) {
  return date.toLocaleString("en-IN", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatHour(hour) {
  const normalized = hour % 12 || 12;
  return `${normalized} ${hour < 12 ? "AM" : "PM"}`;
}

function buildSparseLabels(series, maxLabels) {
  if (series.length <= maxLabels) {
    return series.map((point, index) => ({ index, label: shortDate(point.date) }));
  }
  const step = Math.ceil(series.length / maxLabels);
  const labels = [];
  for (let index = 0; index < series.length; index += step) {
    labels.push({ index, label: shortDate(series[index].date) });
  }
  if (labels[labels.length - 1]?.index !== series.length - 1) {
    labels.push({ index: series.length - 1, label: shortDate(series[series.length - 1].date) });
  }
  return labels;
}

function shortDate(dateKey) {
  return parseDateKey(dateKey).toLocaleDateString("en-IN", { month: "short", day: "numeric" });
}

function humanizeText(text) {
  return text
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[-_]/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}
