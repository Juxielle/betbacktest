const { chromium } = require("playwright");
const { spawn, execFileSync } = require("node:child_process");
const {
  mkdtempSync,
  writeFileSync,
  unlinkSync,
  rmdirSync,
} = require("node:fs");
const { randomBytes } = require("node:crypto");
const { join, resolve } = require("node:path");
const { tmpdir } = require("node:os");
const { setTimeout: delay } = require("node:timers/promises");
async function run() {
  const dir = mkdtempSync(join(tmpdir(), "betlab-"));
  const file = join(dir, "lab.sqlite");
  writeFileSync(file, "");
  const env = {
    ...process.env,
    APP_ENV: "testing",
    APP_KEY: "base64:" + randomBytes(32).toString("base64"),
    DB_CONNECTION: "sqlite",
    DB_DATABASE: file,
    DB_URL: "",
    CACHE_STORE: "array",
    SESSION_DRIVER: "file",
    QUEUE_CONNECTION: "sync",
    MAIL_MAILER: "array",
    SANCTUM_STATEFUL_DOMAINS: "127.0.0.1:15173",
    BETLAB_API_PROXY: "http://127.0.0.1:18031",
  };
  const cwd = resolve("../backend");
  env.APP_CONFIG_CACHE = join(dir, "config.php");
  let php, web, browser;
  try {
    for (const args of [
      ["migrate"],
      ["db:seed", "--class=PlansCoreSeeder"],
      ["db:seed", "--class=RbacCoreSeeder"],
      ["db:seed", "--class=DemoMatchesSeeder"],
    ]) {
      execFileSync("php", ["artisan", ...args, "--no-interaction"], {
        env,
        cwd,
      });
    }
    php = spawn(
      "php",
      ["-S", "127.0.0.1:18031", "-t", "public", "public/index.php"],
      { cwd, env, windowsHide: true, stdio: "ignore" },
    );
    web = spawn(
      process.execPath,
      [
        "node_modules/vite/bin/vite.js",
        "--host",
        "127.0.0.1",
        "--port",
        "15173",
        "--strictPort",
        "--bypass-lock",
      ],
      { env, windowsHide: true, stdio: ["ignore", "ignore", "inherit"] },
    );
    const url = "http://127.0.0.1:15173";
    for (let i = 0; i < 60; i++) {
      await delay(250);
      if (php.exitCode !== null || web.exitCode !== null)
        throw Error("Local server failed");
      if (
        await fetch(url + "/api/v1/matches").then(
          (r) => r.ok,
          () => false,
        )
      )
        break;
    }
    browser = await chromium.launch();
    const page = await browser.newPage();
    page.setDefaultTimeout(10000);
    page.on("pageerror", console.error);
    page.on("response", (r) => {
      if (r.status() >= 400) console.log(r.status(), r.url());
    });
    await page.goto(url);
    const trainingResponses = [];
    page.on("response", (response) => {
      if (response.url().includes("/training?") && response.ok())
        trainingResponses.push(response);
    });
    await page.getByText("Créer un compte", { exact: true }).click();
    const password = page.getByLabel("Mot de passe");
    await password.fill("short");
    if (!(await password.evaluate((input) => input.validity.tooShort)))
      throw Error("Le minimum de longueur doit rester actif à l'inscription.");
    await page.getByLabel("Nom", { exact: true }).fill("Testeur");
    await page.getByLabel("Adresse e-mail").fill("lab@example.test");
    await page
      .getByLabel("Mot de passe")
      .fill(randomBytes(20).toString("hex") + "A1");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Créer mon compte" }).click();
    const credit = page.getByRole("button", { name: "Modifier le solde fictif" });
    await credit.waitFor();
    await page.getByRole("button", { name: "Historique" }).click();
    await page.getByText("Aucun ticket sur cette période.").waitFor();
    await page.getByRole("button", { name: "Matchs", exact: true }).click();
    execFileSync(
      "php",
      [
        "-r",
        `(new PDO('sqlite:'.getenv('DB_DATABASE')))->exec("UPDATE users SET email_verified_at=CURRENT_TIMESTAMP; UPDATE subscriptions SET plan_id=(SELECT id FROM plans WHERE slug='premium')");`,
      ],
      { env, cwd },
    );
    await credit.click();
    const popup = page.getByRole("dialog", { name: "Modifier le solde fictif" });
    await popup.waitFor();
    await page.keyboard.press("Escape");
    await popup.waitFor({ state: "hidden" });
    await credit.click();
    await page.getByLabel("Nouveau solde").fill("900");
    await popup.getByRole("button", { name: "Enregistrer", exact: true }).click();
    const ticketsTab = page.getByRole("button", { name: "Tickets", exact: true });
    const matchesTab = page.getByRole("button", { name: "Matchs", exact: true });
    const selectedTab = page.getByRole("button", { name: /^Matches sélectionnés/ });
    const openTab = page.getByRole("button", { name: /^Tickets ouverts/ });
    const newTicket = page.getByRole("button", { name: "Créer le ticket" });
    const simulate = page.getByRole("button", { name: "Simuler les tickets" });
    async function expectNoTicket() {
      await ticketsTab.click();
      await selectedTab.click();
      if (await newTicket.isEnabled()) throw Error("Sélection non vide");
      await openTab.click();
      if ((await page.locator(".builder").count()) || (await simulate.isEnabled()))
        throw Error("Ticket inattendu");
      await matchesTab.click();
    }
    await popup.waitFor({ state: "hidden" });
    await credit.click();
    await page.getByText(/Solde actuel/).filter({ hasText: /900(\.00)? EUR/ }).waitFor();
    if (Number(await page.getByLabel("Nouveau solde").inputValue()) !== 900)
      throw Error("Solde actuel absent du formulaire");
    await page.getByLabel("Nouveau solde").fill("1000");
    await popup.getByRole("button", { name: "Enregistrer", exact: true }).click();
    await credit.click();
    await page.getByText(/Solde actuel/).filter({ hasText: /1000(\.00)? EUR/ }).waitFor();
    await page.getByRole("button", { name: "Annuler", exact: true }).click();
    await popup.waitFor({ state: "hidden" });
    const competition = page.getByLabel("Compétition", { exact: true });
    await page.getByText("Premier League · 2025-2026").waitFor();
    await page.getByText("Liverpool FC – AFC Bournemouth").waitFor();
    if (
      (await page
        .getByLabel("Saison", { exact: true })
        .locator("option")
        .count()) !== 16 ||
      (await page.getByLabel("Source des cotes").inputValue()) !==
        "Market · moyenne"
    )
      throw Error("Import des saisons incomplet");
    if ((await competition.locator("option").count()) !== 11)
      throw Error("Catalogue incomplet");
    await page.getByLabel("Saison", { exact: true }).selectOption("2010-2011");
    await page.getByText(/10 matchs · Cotes historiques/).waitFor();
    const day = page.getByLabel("Journée", { exact: true });
    if (
      (await day.inputValue()) !== "1" ||
      (await day.locator('option[value=""]').count())
    )
      throw Error(
        "La première journée doit être sélectionnée sans option globale",
      );
    await day.selectOption("2");
    if (
      (await day.inputValue()) !== "2" ||
      (await page
        .getByRole("button", { name: "Réinitialiser", exact: true })
        .count())
    )
      throw Error("Filtre de journée incorrect");
    await competition.selectOption("La_Liga");
    await page.getByText("La Liga · 2025-2026").waitFor();
    await page.getByText("Girona FC – Rayo Vallecano").waitFor();
    const season = page.getByLabel("Saison", { exact: true });
    if (
      (await season.locator("option").count()) !== 16 ||
      (await day.inputValue()) !== "1" ||
      (await day.locator("option").count()) !== 38 ||
      (await page.locator(".fixture").count()) !== 10
    )
      throw Error("Calendrier de La Liga incomplet");
    await season.selectOption("2010-2011");
    await page.getByText(/Hércules CF – Athletic Club/).waitFor();
    await competition.selectOption("Ligue_1");
    await page.getByText("Stade Rennais FC – Olympique de Marseille").waitFor();
    await page.getByText("305 matchs · 34 journées").waitFor();
    if (
      (await season.locator("option").count()) !== 16 ||
      (await page.locator(".fixture").count()) !== 9
    )
      throw Error("Calendrier de Ligue 1 incomplet");
    await season.selectOption("2019-2020");
    await page.getByText("279 matchs · 28 journées").waitFor();
    await day.selectOption("28");
    await page.getByText(/9 matchs · Cotes historiques/).waitFor();
    await competition.selectOption("Serie_A");
    await page.getByText("Genoa – Lecce").waitFor();
    if ((await season.locator("option").count()) !== 16)
      throw Error("Saisons de Serie A incomplètes");
    await season.selectOption("2022-2023");
    await page.getByText("381 matchs · 38 journées + barrage").waitFor();
    await day.selectOption({ label: "Barrage de maintien" });
    await page.getByText("Spezia – Hellas Verona").waitFor();
    await page.getByRole("tab", { name: "Score exact" }).click();
    await page.getByRole("button", { name: /Score exact · 1–1/ }).waitFor();
    await competition.selectOption("Bundesliga");
    await page.getByText("FC Bayern München – RB Leipzig").waitFor();
    await page.getByText("306 matchs · 34 journées").waitFor();
    if (
      (await season.locator("option").count()) !== 16 ||
      (await day.locator("option").count()) !== 34 ||
      (await page.locator(".fixture").count()) !== 9
    )
      throw Error("Calendrier de Bundesliga incomplet");
    await season.selectOption("2010-2011");
    await page.getByText("Bayern München – VfL Wolfsburg").waitFor();
    await page.getByText("305 matchs · 34 journées").waitFor();
    await competition.selectOption("Champions_League");
    await page.getByText("281 matchs · 25 tours").waitFor();
    const round = page.getByLabel("Tour", { exact: true });
    if ((await season.locator("option").count()) !== 16 ||
        (await round.inputValue()) !== "1" ||
        (await page.locator(".fixture").count()) !== 18)
      throw Error("Calendrier de Ligue des champions incomplet");
    await round.selectOption({ label: "Finale" });
    await page.getByText("Paris Saint-Germain – Arsenal").waitFor();
    await season.selectOption("2010-2011");
    await page.getByText("212 matchs · 21 tours").waitFor();
    await round.selectOption({ label: "Finale" });
    await page.getByText("Barcelona – Manchester United").waitFor();
    await competition.selectOption("Europa_League");
    await page.getByText("271 matchs · 25 tours").waitFor();
    if ((await season.locator("option").count()) !== 16 ||
        (await round.inputValue()) !== "1" ||
        (await page.locator(".fixture").count()) !== 18)
      throw Error("Calendrier de Ligue Europa incomplet");
    await round.selectOption({ label: "Finale" });
    await page.getByText("SC Freiburg – Aston Villa").waitFor();
    await season.selectOption("2010-2011");
    await page.getByText("479 matchs · 23 tours").waitFor();
    await page.getByText(/24 matchs · Scores à 90 minutes/).waitFor();
    await round.selectOption({ label: "Finale" });
    await page.getByText("Porto – Braga").waitFor();
    await competition.selectOption("CAN");
    await page.getByText("52 matchs · 8 tours").waitFor();
    if ((await season.locator("option").count()) !== 9 ||
        (await round.inputValue()) !== "1" ||
        (await page.locator(".fixture").count()) !== 12)
      throw Error("Calendrier de CAN incomplet");
    await round.selectOption({ label: "Match pour la 3e place" });
    await page.getByText("Egypt – Nigeria").waitFor();
    await round.selectOption({ label: "Finale" });
    await page.getByText("Senegal – Morocco").waitFor();
    await page.getByRole("tab", { name: "Double chance" }).click();
    await season.selectOption("2010");
    await page.getByText("29 matchs · 7 tours").waitFor();
    await page.getByText("Angola – Mali").waitFor();
    await competition.selectOption("World_Cup");
    await page.getByText("104 matchs · 9 tours").waitFor();
    await page.getByText(/24 matchs · Scores à 90 minutes/).waitFor();
    if ((await season.locator("option").count()) !== 6 || (await round.inputValue()) !== "1")
      throw Error("Calendrier de Coupe du monde incomplet");
    await page.getByRole("button", { name: "Afficher plus de matchs" }).click();
    if ((await page.locator(".fixture").count()) !== 24)
      throw Error("Journée de Coupe du monde incomplète");
    await round.selectOption({ label: "Seizièmes de finale" });
    await page.getByText(/16 matchs · Scores à 90 minutes/).waitFor();
    await round.selectOption({ label: "Finale" });
    await page.getByText("Spain – Argentina").waitFor();
    await page.getByRole("tab", { name: "Remboursé si nul" }).click();
    await season.selectOption("2006");
    await page.getByText("64 matchs · 8 tours").waitFor();
    await page.getByText("Germany – Costa Rica").waitFor();
    await competition.selectOption("Copa_Libertadores");
    await page.getByText(/Aucun calendrier importé pour Copa Libertadores/).waitFor();
    if (await page.locator(".fixture").count())
      throw Error("Matchs non filtrés");
    await competition.selectOption("Premier_League");
    await page.getByLabel("Saison", { exact: true }).selectOption("2011-2012");
    await page.getByText("Premier League · 2011-2012").waitFor();
    if (await page.getByLabel("Club", { exact: true }).count())
      throw Error("Filtre Club présent");
    await page.getByText(/10 matchs · Cotes historiques/).waitFor();
    if ((await day.inputValue()) !== "1")
      throw Error("Journée initiale incorrecte");
    await page.getByLabel("Source des cotes").selectOption("Bet365");
    const historical = page
      .locator(".fixture")
      .filter({ hasText: "Newcastle United – Arsenal FC" });
    for (const [name, count] of [
      ["Double chance", 3],
      ["Les deux équipes marquent", 2],
      ["Handicap asiatique", 2],
      ["Over / Under", 12],
    ]) {
      await historical.getByRole("tab", { name }).click();
      if ((await historical.locator(".odds button").count()) !== count)
        throw Error("Cotes manquantes " + name);
    }
    if (
      (await historical
        .locator(".odds button")
        .filter({ hasText: "≈" })
        .count()) !== 10
    )
      throw Error("Estimations non identifiées");
    if (!trainingResponses.length) throw Error("Archive non chargée");
    for (const response of trainingResponses) {
      const list = (await response.json()).data;
      const params = new URL(response.url()).searchParams;
      const expected = {
        "Champions_League/2025-2026": 281,
        "Champions_League/2010-2011": 212,
        "Europa_League/2025-2026": 271,
        "Europa_League/2010-2011": 479,
        "CAN/2025": 52,
        "CAN/2010": 29,
        "World_Cup/2006": 64,
        "World_Cup/2026": 104,
        "Ligue_1/2019-2020": 279,
        "Ligue_1/2025-2026": 305,
        "Serie_A/2022-2023": 381,
        "Bundesliga/2010-2011": 305,
        "Bundesliga/2025-2026": 306,
      }[params.get("competition") + "/" + params.get("season")] ?? 380;
      if (
        list.length !== expected ||
        list.some((m) =>
          Object.keys(m).some((k) => /score|verdict|result|^h$|^a$/.test(k)),
        )
      )
        throw Error("Résultats divulgués");
    }
    await expectNoTicket();
    await page.setViewportSize({ width: 390, height: 844 });
    const under = historical.getByRole("button", { name: /Moins de 0,5/ });
    await under.click();
    await ticketsTab.click();
    await page.getByText("Sélection en cours · 1").waitFor();
    if (await page.locator(".builder").count()) throw Error("Ticket créé trop tôt");
    await newTicket.click();
    const sheet = page.locator(".ticket-workspace");
    await sheet.getByText("Simple", { exact: true }).waitFor();
    await sheet.getByText(/Retour potentiel/).waitFor();
    const matches = sheet.locator(".ticket-matches summary");
    const pick = sheet.locator(".pick-row");
    if (await pick.isVisible()) throw Error("Match déjà déplié");
    await matches.click();
    await pick.waitFor();
    await matches.click();
    await pick.waitFor({ state: "hidden" });
    await matches.click();
    if (await sheet.locator(".builder .ticket-actions").count())
      throw Error("Actions dans le ticket");
    await sheet.getByText("Dupliquer le ticket 1").click();

    await page.setViewportSize({ width: 1280, height: 720 });
    await matchesTab.click();
    await historical.getByRole("tab", { name: "Double chance" }).click();
    await historical.getByRole("button", { name: /^12 / }).click();
    await ticketsTab.click();
    await newTicket.click();
    await simulate.click();
    await page.getByText("Ticket 2", { exact: true }).waitFor();
    if (
      (
        await page.locator("article strong[data-verdict]").allTextContents()
      ).join() !== "Gagné,Perdu"
    )
      throw Error("Règlement historique incorrect");
    const scores = page.locator(".result-grid .final-score");
    if (
      (await scores.getByText("Score réel").count()) !== 2 ||
      (await scores.locator("b").allTextContents()).join() !== "0 – 0,0 – 0"
    )
      throw Error("Scores réels incorrects");
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      if (
        !(await scores.first().isVisible()) ||
        (await page
          .locator(".result-ticket")
          .evaluateAll((cards) =>
            cards.some((card) => card.scrollWidth > card.clientWidth),
          ))
      )
        throw Error("Affichage des résultats incorrect");
      if (process.env.BETLAB_SCREENSHOTS)
        await page.locator(".simulation-results").screenshot({
          path: join(tmpdir(), "betlab-results-" + width + ".png"),
        });
    }
    await page.getByRole("button", { name: "Historique" }).click();
    await page.getByText("2 tickets", { exact: true }).waitFor();
    await page.getByText("Hier", { exact: true }).click();
    await page.getByText("Aucun ticket sur cette période.").waitFor();
    await page.getByText("7 derniers jours", { exact: true }).click();
    await page.getByText("2 tickets", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Matchs", exact: true }).click();
    await page.getByText("Matchs à venir", { exact: true }).click();
    const firstMatch = page.locator(".odds").first();
    const fixtures = page.locator(".fixture");
    const first = fixtures.first();
    async function switchMarket(name, count) {
      const tab = first.getByRole("tab", { name });
      await tab.click();
      if (
        (await first.getByRole("tab", { selected: true }).count()) !== 1 ||
        (await fixtures
          .nth(1)
          .getByRole("tab", { name: "Résultat du match", selected: true })
          .count()) !== 1 ||
        (await tab.getAttribute("aria-selected")) !== "true" ||
        (await firstMatch.locator("button").count()) !== count
      )
        throw Error("Marché incorrect : " + name);
    }
    await switchMarket("Double chance", 3);
    await switchMarket("Les deux équipes marquent", 2);
    await switchMarket("Total de buts", 6);
    await switchMarket("Résultat du match", 3);
    if (
      (await firstMatch.locator("b").allTextContents()).some((value) =>
        /,\d*0$|\./.test(value),
      )
    )
      throw Error("Format de cote incorrect");
    await expectNoTicket();
    const firstOdd = firstMatch.locator("button").first();
    await firstOdd.click();
    await firstOdd.click();
    await expectNoTicket();
    await firstOdd.click();
    await ticketsTab.click();
    await newTicket.click();
    await page.getByText("Supprimer le ticket 1").click();
    await expectNoTicket();
    await firstOdd.click();
    await page.locator(".odds").nth(1).locator("button").first().click();
    await ticketsTab.click();
    await page.getByText("Sélection en cours · 2").waitFor();
    await page.getByRole("button", { name: /Tickets ouverts 0/ }).waitFor();
    await newTicket.click();
    await page.getByText("Ticket 1 · 2").waitFor();
    await page
      .locator(".builder")
      .getByText("Combiné", { exact: true })
      .waitFor();
    await selectedTab.click();
    if (await newTicket.isEnabled()) throw Error("Sélections non réinitialisées");
    await matchesTab.click();
    await firstOdd.click();
    await ticketsTab.click();
    await page.getByText("Effacer", { exact: true }).click();
    await openTab.click();
    await page.getByText("Ticket 1 · 2").waitFor();
    await matchesTab.click();
    await firstOdd.click();
    await ticketsTab.click();
    await newTicket.click();
    await page.getByLabel("Mise virtuelle du ticket 2").fill("5");
    await page.getByText("Dupliquer le ticket 2").click();
    await matchesTab.click();
    await switchMarket("Double chance", 3);
    await firstMatch.getByRole("button", { name: /^1X / }).click();
    await ticketsTab.click();
    await newTicket.click();
    await matchesTab.click();
    await switchMarket("Résultat du match", 3);
    await ticketsTab.click();
    await page.getByText("Ticket 2 · 1").click();
    await page.locator(".builder summary").click();
    await page
      .locator(".builder .pick-row")
      .getByText("1 · Domicile")
      .waitFor();
    if (
      (await firstMatch
        .locator("button")
        .first()
        .getAttribute("aria-pressed")) !== "false"
    )
      throw Error("Un ticket existant a réactivé les cotes");
    await page.getByText(/Total misé · 20.00/).waitFor();
    await matchesTab.click();
    await firstOdd.click();
    await ticketsTab.click();
    await openTab.click();
    await simulate.click();
    await page.getByText("Ticket 2", { exact: true }).waitFor();
    if (
      (await page.locator("article strong[data-verdict]").count()) !== 3 ||
      (await page.locator("article span[data-verdict]").count()) !== 4
    )
      throw Error("Résultats incomplets");
    if ((await scores.getByText("Score fictif").count()) !== 4)
      throw Error("Scores fictifs non identifiés");
    await selectedTab.click();
    await page.getByText("Sélection en cours · 1").waitFor();
    await page.getByText("Effacer", { exact: true }).click();
    await page.getByRole("button", { name: "Historique" }).click();
    await page.getByText("5 tickets", { exact: true }).waitFor();
    for (const [width, columns] of [
      [390, 1],
      [1280, 2],
    ]) {
      await page.setViewportSize({ width, height: 844 });
      const layout = await page.locator(".history-grid").evaluate((grid) => {
        const cards = Array.from(grid.children);
        return {
          columns: cards.filter(
            (card) =>
              card.getBoundingClientRect().top ===
              cards[0].getBoundingClientRect().top,
          ).length,
          overflow: grid.scrollWidth > grid.clientWidth,
        };
      });
      if (layout.columns !== columns || layout.overflow)
        throw Error(
          "Disposition de l'historique incorrecte à " + width + " px",
        );
    }
    const simulation = page.getByLabel("Simulation", { exact: true });
    await simulation.selectOption({ index: 1 });
    await page.getByText("3 tickets", { exact: true }).waitFor();
    await simulation.selectOption({ index: 2 });
    await page.getByText("2 tickets", { exact: true }).waitFor();
    if ((await page.locator(".result-ticket").count()) !== 2)
      throw Error("Filtre de simulation incorrect");
    await page.getByText("7 derniers jours", { exact: true }).click();
    await page.getByText("5 tickets", { exact: true }).waitFor();
    if ((await simulation.inputValue()) !== "")
      throw Error("Filtre non réinitialisé");
    await page.getByRole("button", { name: "Matchs", exact: true }).click();
    await page.locator(".odds button").first().click();
    await ticketsTab.click();
    await newTicket.click();
    await page.getByLabel("Mode de règlement").selectOption("official");
    await simulate.click();
    await page.getByText("Annuler ce ticket").click();
    await page.getByText("Annulé", { exact: true }).waitFor();
    await page.getByText("Bankroll", { exact: true }).click();
    await page.getByText("virtual_refund", { exact: true }).waitFor();
    await page.getByText("Backtesting", { exact: true }).click();
    await page.getByLabel("Nom", { exact: true }).fill("Domicile");
    await page.getByText("Enregistrer", { exact: true }).click();
    await page.getByText("Stratégie enregistrée.").waitFor();
    await page.getByLabel("Source").selectOption("synthetic_dev");
    await page.getByLabel("Validation walk-forward").check();
    await page.getByText("Lancer le backtest").click();
    await page.getByText(/85 paris décidés/).waitFor();
    await page.getByLabel("Déconnexion").click();
    await page.getByRole("heading", { name: "Connexion" }).waitFor();
    execFileSync(
      "php",
      [
        "artisan",
        "db:seed",
        "--class=DevTestAccountsSeeder",
        "--no-interaction",
      ],
      { env, cwd },
    );
    for (const login of ["admin", "client"]) {
      await page.getByLabel("Adresse e-mail").fill(login + "@gmail.com");
      await password.fill(login);
      await page
        .getByRole("button", { name: "Accéder au laboratoire" })
        .click();
      await page.getByLabel("Déconnexion").click();
      await page.getByRole("heading", { name: "Connexion" }).waitFor();
    }
    console.log("E2E OK");
  } finally {
    await browser?.close();
    php?.kill();
    web?.kill();
    await delay(300);
    unlinkSync(file);
    rmdirSync(dir);
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
