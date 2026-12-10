<div align="center">

<!-- To add a logo here, put an image you have permission to use in docs/assets and add an img tag. -->
<img src="docs/assets/banner.svg" alt="WareTwin: a digital twin of the warehouse, built on fifteen rupee NFC stickers" width="100%"/>

<br/>

![UPS 2026](https://img.shields.io/badge/UPS-2026-351C15?style=for-the-badge&labelColor=351C15&color=F2B01E)
![Live](https://img.shields.io/badge/live-13--205--10--50.sslip.io-2FB5A5?style=for-the-badge&labelColor=0E1C26)

![React](https://img.shields.io/badge/React-19-0E1C26?style=flat-square&logo=react&logoColor=61DAFB)
![Vite](https://img.shields.io/badge/Vite-8-0E1C26?style=flat-square&logo=vite&logoColor=FFD62E)
![Three.js](https://img.shields.io/badge/Three.js-3D_map-0E1C26?style=flat-square&logo=threedotjs&logoColor=white)
![Java](https://img.shields.io/badge/Java-25-0E1C26?style=flat-square&logo=openjdk&logoColor=white)
![Spring Boot](https://img.shields.io/badge/Spring_Boot-4.1-0E1C26?style=flat-square&logo=springboot&logoColor=6DB33F)
![MySQL](https://img.shields.io/badge/MySQL-8.4-0E1C26?style=flat-square&logo=mysql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-0E1C26?style=flat-square&logo=docker&logoColor=2496ED)
![Caddy](https://img.shields.io/badge/Caddy-HTTPS-0E1C26?style=flat-square&logo=caddy&logoColor=1F88C0)
![AWS](https://img.shields.io/badge/AWS-Lightsail-0E1C26?style=flat-square&logo=amazonaws&logoColor=F2B01E)

**[What it is](#what-is-waretwin)** &nbsp;|&nbsp;
**[Tour](#a-tour-of-the-app)** &nbsp;|&nbsp;
**[How a job travels](#how-one-job-travels)** &nbsp;|&nbsp;
**[The brains](#the-brains)** &nbsp;|&nbsp;
**[Run it](#run-it-on-your-laptop)** &nbsp;|&nbsp;
**[Deploy it](#deploy-on-aws-lightsail)** &nbsp;|&nbsp;
**[Every file](#every-file-and-what-it-does)**

</div>

---

## What is WareTwin

A **digital twin** is a copy of something real, kept on a computer, that stays in step with the real thing. WareTwin is a digital twin of a **warehouse**: its floors, shelves, boxes, trucks, workers and orders.

It does three things, in this order.

| Step | What happens | Where you see it |
|---|---|---|
| **1. Track** | A worker touches a cheap **NFC sticker** on the shelf to start a job and a sticker on the truck to finish it. The gap between the two touches is the real job time. | Home, Orders, Map, worker phone |
| **2. Predict** | From those times the system learns how long each job takes and how fast each worker is. It then plays out tomorrow on the computer, and forecasts the next four months of orders. | Tomorrow, Order forecast |
| **3. Advise** | It tells the manager what to change before a problem shows up: add two workers tomorrow, move some boxes to the overflow warehouse, give urgent jobs to the fastest people. | Tomorrow, Surge planner, Home alerts |

### Why not Excel, and why not sensors

| Option | Cost | Can it predict? | Weak point |
|---|---|---|---|
| Excel sheet | Very low | No | Only stores the past. Someone has to type everything in. |
| Sensors, cameras, RFID readers, drones | Very high to install, higher to repair | Yes | Needs hardware across the whole building. |
| **WareTwin with NFC stickers** | About Rs 15 per sticker, no power, no wiring | Yes | A worker has to touch a sticker. |

One sticker sits at every spot where exactly one box can be stored, and one more sticker sits at each truck. That is the whole hardware list.

---

## A tour of the app

Open the site, log in as a manager, and use the menu on the left. Workers log in on their phone and only see their own jobs.

| Page | Link | What it answers |
|---|---|---|
| **Home** | `#home` | What is happening today? Orders waiting, running and done, what needs attention, and who is working on what. |
| **Orders** | `#orders` | Where is each customer order? Create an order, release it to workers, follow it to the truck and to the customer, and see the tap links for its boxes. |
| **Stock** | `#stock` | Which boxes do we hold, for which company, where, and for how long? Receive new boxes from a company onto free shelf spots. |
| **Map** | `#map` | Where is everything right now? A 3D warehouse you can rotate, with workers walking their routes between a shelf and a truck. |
| **Crew** | `#crew` | How fast is each worker, how tired are they, and are they on track for the daily minimum? Age is never used. |
| **Tomorrow** | `#tomorrow` | Will tomorrow's orders fit in the day? Replays the day with the real crew, then writes advice. Includes an animated replay. |
| **Order forecast** | `#forecast` | How many orders will each company send over the next four months, and what should we store where? |
| **Surge planner** | `#surge` | A big batch is coming. Do we have room and hands? And what happens to tomorrow if a worker is on leave or a truck does not come? |
| **NFC stickers** | `#stickers` | The exact link to write onto each sticker. |
| **Past data** | `#past` | The jobs the model learned from, with a download of the rows as a CSV file. |
| **Setup** | `#setup` | Warehouses, floors, shelves, boxes, trucks and workers, the **Reset from now** button for demos, and the switch for the worker tap buttons. |
| **How it works** | `#help` | A one minute explanation inside the app. |
| **Worker phone** | `/phone`, `/tap/CODE` | The page a worker sees: my jobs, scan, history, and how tired I am. Touching a sticker opens `/tap/CODE` and sends the tap. |

> `#demand` (Demand watch) still exists in the code but is not in the menu. The Order forecast page replaced it.

---

## How one job travels

An order becomes jobs, each job is started and finished by two touches, and the two touches become saved data.

```mermaid
sequenceDiagram
    autonumber
    actor M as Manager
    actor W as Worker
    participant S as NFC sticker
    participant P as Phone browser
    participant B as Spring Boot backend
    participant D as MySQL

    M->>B: Create an order and release it to workers
    B->>D: One WAITING job per box, with a due time and an expected time
    W->>S: Touch the shelf sticker (for example A1-7)
    S-->>P: Phone opens the link /tap/A1-7
    P->>B: POST /api/tap with the code
    B->>D: Job becomes RUNNING, start time saved
    W->>S: Carry the box, touch the truck sticker (TRK-0001)
    P->>B: POST /api/tap with the truck code
    B->>D: Job becomes DONE, real seconds saved
    B->>B: Learn from the new job in the background
```

A job has three states.

```mermaid
stateDiagram-v2
    [*] --> WAITING: order released
    WAITING --> RUNNING: shelf sticker touched
    RUNNING --> DONE: truck sticker touched
    DONE --> [*]
```

**Due times.** Urgent 15 minutes, Normal 60 minutes, Low 4 hours.

**Expected time.** For every job the app predicts a normal time from four facts: walking distance, floor, heavy box or not, and hour of day. The next section explains the model.

**Sticker codes the server understands.**

| Code | Meaning |
|---|---|
| `A1-7` | Rack A, floor 1, bay 7. The box stored there starts. |
| `SHF-0001` | A whole shelf. The worker's waiting job on that shelf starts. |
| `BOX-...` | A sticker stuck on a box itself. |
| `BOXID-12` | Used by the on-screen tap buttons (see below). |
| `TRK-0001` | A truck. Finishes the worker's running job for that truck. |

**Guard rails.** A worker on a break cannot tap. A job given to someone else cannot be taken. A worker cannot start a second job while one is running.

**Tap buttons.** The worker phone has two on-screen buttons, "I am at the shelf" and "I am at the truck", for testing without stickers. A manager can hide them with **Setup, Tap buttons for workers**. When they are off, the buttons disappear within about 5 seconds and the server refuses button taps, so only real stickers count.

---

## The brains

No external AI service is used. Everything below runs inside the app.

### 1. Job time: a Random Forest

| | |
|---|---|
| **Model** | A **Random Forest** written from scratch (`Forest.java`). Many small decision trees each guess a time and the average of their guesses is the answer. |
| **Inputs** | Walking distance, floor, heavy box or not, hour of day. |
| **Learns from** | Past finished jobs: every pair of taps is one example, and the answer it learns is the real seconds. |
| **Honest test** | Jobs are sorted by time. A 60-tree forest is trained on the first 80 percent and scored on the last 20 percent, and compared with a plain rule. The final 80-tree forest is trained on everything. |
| **Plain rule** | With fewer than 60 finished jobs the app uses `170 s + 30 s for each floor above the first + 25 s if heavy`. |
| **Keeps learning** | It retrains in the background after every finished job and once at start-up. |

### 2. Crew: pace, drain and daily minimum

* **Pace** is real time divided by expected time over the last 30 days. Below 0.92 is a **Sprinter**, 0.92 to 1.08 is **Steady**, above 1.08 is **Easy-pace**. It shows only after 5 finished jobs.
* **Drain meter** goes from 0 (fresh) to 100 (exhausted) and is counted from today's jobs only. Work adds points, rest takes them away.

| What happens | Points |
|---|---|
| Finish a job on floor 1 | +2 |
| Floor 2 / floor 3 | +3 / +4 |
| Heavy box | +1 |
| Walk over 40 m | +1 |
| Tea break / lunch | -8 / -20 |
| Each quiet minute between jobs | -0.15 |

Green below 40, amber 40 to 70, red above 70. At 90 or more a worker gets no new jobs unless everyone is that tired.

* **Daily minimum** is the higher of 70 percent of what the middle worker usually finishes, and a fixed floor based on how many jobs fit in a shift. A worker is flagged "worth a chat" only when they were under the minimum on at least 3 of the last 14 days **and** are clearly slower than the team.

All these numbers live in `Rules.java`. They can be changed while the app runs through `/api/settings`, and the Crew page shows the rules in use.

### 3. Smart pick: who gets which job

```mermaid
flowchart TD
    A["New job"] --> B["Remove workers on a break, or busy longer than the job can wait"]
    B --> C["Remove very tired workers, drain 90 or more"]
    C --> D{"Urgent job?"}
    D -- "Yes" --> E["Pick the worker with the best pace"]
    D -- "No" --> F["Prefer workers with an empty queue"]
    F --> G["Pick the worker with the least work so far today"]
    E --> H["Write the reason in plain words"]
    G --> H
```

Urgent jobs go to the fastest free worker. Normal and Low jobs are shared equally. The reason is shown on the Orders page, for example "Meera has the least work so far today, so this job goes here".

### 4. Tomorrow: replaying the next day

The simulator (`DaySimulator.java`) steps a clock forward 5 seconds at a time from 06:00 to 14:00 with the real orders, the real crew speeds and the tiredness rules.

1. Finish jobs whose time is up, and add their points to the worker's drain.
2. Apply breaks (tea at 10:00 for 12 minutes, lunch at 12:30 for 45 minutes, the second half of the crew 15 minutes later).
3. Hand waiting jobs to free workers with Smart pick.
4. Record the queue and who is doing what.

A job's duration is `normal time x worker pace x tiredness x a small seeded wobble`. The same plan always gives the same result. A day is about 6,000 steps, so it finishes in well under a second.

It plays the day **twice**, once with Smart pick and once with "first free worker", so the benefit is visible. The page then writes advice by fixed rules: how many extra workers, which hours jam up, whether the shelves are full, and whether another warehouse is needed.

### 5. Order forecast: Holt-Winters

| | |
|---|---|
| **Model** | **Holt-Winters, multiplicative**, in the browser (`forecastModel.js`). It keeps a **level** (where orders are now), a **trend** (growth per month) and 12 **seasonal** numbers. |
| **Formula** | `forecast = (level + months ahead x trend) x season` |
| **Learns from** | 24 months of orders for 6 companies, Dec 2024 to Nov 2026, in `frontend/src/data/order-history.csv`. This is **sample data** made by `tools/make-history.mjs`. |
| **Training** | Tries 150 settings (6 x 5 x 5 smoothing values) and keeps the one with the smallest one-month errors. |
| **Test** | Trained on the first 21 months, asked to predict the last 3 it never saw. The average miss is about 5 percent. |
| **Output** | The next 4 months, with an 80 percent range, plus storage advice: 15 percent or more above this month is "busy", 13 percent or more below is "quiet". |

The Excel file `WareTwin_order_forecast.xlsx` holds the same history, the predictions and the model test, so anyone can check the numbers.

### 6. Surge planner

**Check room and hands.** Type a product, a number of boxes, an arrival time and a ship-by time. It compares free shelf spots with boxes arriving, and the crew's spare capacity with the jobs needed (each box is 2 jobs). It then builds and costs the options: do nothing, overflow area, hire part-timers, move boxes to the other warehouse, and combinations. The cheapest option with no late orders is recommended, and a profit check shows whether the batch is worth taking. All money numbers are assumptions you can change (`Assumptions.java`).

**Test a change.** Pick one or more changes (workers on leave, a late starter, extra boxes at an hour, everyone slower, a truck that does not come, orders arriving earlier). The same day replay runs with the change, the result is compared with a normal day, and a sentence is written for each change. If the day gets worse, it tries fixes on its own: 1 to 6 temporary workers, urgent boxes to the fastest workers, or sending one company's boxes to the other warehouse.

Nothing new is trained here. It reuses the job-time model and the day replay. The sentences come from templates, not from a chatbot.

### 7. Alerts

`AlertController` turns the live state into short warnings: a worker is very tired, a job is past its due time, a job is taking much longer than expected, or an urgent job still has no worker.

---

## Architecture

```mermaid
flowchart LR
    subgraph Floor["On the warehouse floor"]
        ST["NFC sticker"] -->|"touch"| PH["Worker phone"]
    end
    MG["Manager browser"]
    subgraph Server["One small server, started by Docker Compose"]
        CD["Caddy: HTTPS and the website files"] -->|"/api"| BE["Spring Boot backend"]
        BE --> DB[("MySQL 8.4")]
    end
    PH -->|"HTTPS"| CD
    MG -->|"HTTPS"| CD
```

| Layer | Technology | Notes |
|---|---|---|
| Frontend | React 19, Vite 8, Three.js | Plain CSS, hash routing, no UI library. The 3D map is `warehouse3d.js`. |
| Backend | Java 25, Spring Boot 4.1, Spring Data JPA | Only `spring-security-crypto` is used, for bcrypt. Auth is a small custom token filter. |
| Database | MySQL 8.4 | Tables are created and updated automatically (`ddl-auto=update`). Time zone Asia/Kolkata. |
| Excel | Apache POI | The `/api/data/export` endpoint, which builds an Excel file of past jobs. |
| Web server | Caddy 2 | Serves the built site, forwards `/api`, gets HTTPS certificates by itself. |
| Packaging | Docker, Docker Compose | Three containers: `db`, `backend`, `web`. |
| Hosting | AWS Lightsail, Ubuntu, 2 GB | Free HTTPS address from `sslip.io`. |

---

## Data model

Links between tables are stored as plain ids.

```mermaid
erDiagram
    WAREHOUSE ||--o{ FLOOR : has
    FLOOR ||--o{ SHELF : holds
    SHELF ||--o{ BOX : stores
    WAREHOUSE ||--o{ TRUCK : docks
    WAREHOUSE ||--o{ WORKER : employs
    ORDER ||--o{ BOX : books
    ORDER }o--|| TRUCK : "leaves on"
    BOX ||--o{ JOB : "is moved by"
    TRUCK ||--o{ JOB : receives
    WORKER ||--o{ JOB : does
    JOB ||--o{ TAP : records
    WORKER ||--o{ BREAK_TIME : takes
    WORKER ||--o| APP_USER : "logs in as"
    APP_USER ||--o{ AUTH_TOKEN : holds
    WAREHOUSE ||--o{ SURGE_PLAN : saves
    WAREHOUSE ||--o{ DEMAND_SIGNAL : watches

    BOX {
        long id
        string label
        string nfcCode
        boolean heavy
        string client
        string category
        string orderRef
    }
    JOB {
        long id
        string priority
        string status
        instant startedAt
        instant finishedAt
        int expectedSeconds
        int actualSeconds
        string predictedBy
        boolean sample
    }
    ORDER {
        long id
        string orderRef
        string customer
        string city
        date dispatchDate
        int transitDays
        string priority
    }
    TAP {
        long id
        string nfcCode
        instant tappedAt
    }
```

| Table | Holds |
|---|---|
| `Warehouse`, `Floor`, `Shelf` | The layout. A shelf has a name (rack), a floor and a number of bays. |
| `Box` | One stored box: its spot, company (client), category, weight, heavy flag and sticker code. |
| `Truck` | A truck at a dock, with its sticker code (`TRK-0001`). |
| `Worker` | A person on the crew. |
| `Order` | A customer order: who, where, when it leaves, how many days in transit, priority. |
| `Job` | One box carried to one truck by one worker, with expected and real seconds. `sample` marks generated history. |
| `Tap` | One sticker touch, with its time. |
| `BreakTime` | A tea, lunch or other break. |
| `AppUser`, `AuthToken` | Logins (manager or worker) and their sessions. |
| `Setting` | Saved changes to the crew rules, and the tap-button switch. |
| `SurgePlan` | A plan chosen on the Surge planner. |
| `DemandSignal` | Rows for the hidden Demand watch page. |

---

## Security

| Solid | How |
|---|---|
| Passwords are hashed | bcrypt. No readable password is stored. |
| Logins expire | A random 256-bit token that is valid for 24 hours. |
| Every API call needs a login | Except health, login status, login and creating the very first manager. |
| Two roles | Workers can call only a short list of routes: read boxes, trucks and jobs, read their own crew card, tap, end a break and log out. The phone shows only their own jobs. Managers can do everything. |
| The first manager can only be created once | The server refuses it when a manager already exists. |
| HTTPS | Caddy handles certificates on the live server. |
| The database is private | MySQL has no public port. Only Caddy's ports 80 and 443 are open. Secrets live in `.env`, which is not committed. |

Not done yet: login lockout after wrong passwords, an audit log, and a password reset. Stickers prove presence only while workers play fair: a tap link can also be opened by hand, and a skilled worker could fake the "button tap" flag on a truck tap.

---

## Run it on your laptop

You need **JDK 25**, **Node 22**, and **MySQL 8** running on `localhost:3306`.

### The quick way on Windows

```
start-waretwin.bat
```

It asks for your MySQL root password, opens two windows (backend and frontend) and then opens <http://localhost:5180>.

### By hand

```bash
# 1. Backend (creates the database "waretwin" by itself)
cd backend
export DB_PASSWORD=your-mysql-root-password      # Windows cmd: set DB_PASSWORD=...
./mvnw spring-boot:run                           # Windows: mvnw.cmd spring-boot:run

# 2. Frontend (second terminal)
cd frontend
npm install
npm run dev
```

Open <http://localhost:5180>. The first time, the login page lets you create the **manager** account. Dev requests to `/api` are forwarded to `http://localhost:8080`.

| Variable | Default | Meaning |
|---|---|---|
| `DB_PASSWORD` | none, required | MySQL password |
| `DB_USER` | `root` | MySQL user |
| `PORT` | `8080` | Backend port |
| `WT_PORT` | `5180` | Frontend dev port |
| `WT_API` | `http://localhost:8080` | Where the frontend forwards `/api` |

### Demo data

* In the app: **Setup, Reset from now**. It rebuilds the last 30 days of past work and the orders for today, tomorrow and later, counted from this moment. It takes 2 to 3 minutes. Workers, trucks and shelves are kept.
* From the command line: `load-demo-data.bat` asks for the manager login and runs `seed-demo.mjs`.

### Use it on a phone

Put the phone on the **same Wi-Fi** as the laptop and open `http://<laptop address>:5180`. The address is printed by Vite as "Network". If it does not load, allow Node.js through Windows Firewall on private networks.

---

## NFC stickers

1. Buy plain NFC stickers (about Rs 15 each).
2. On a phone, install an app that writes tags, such as **NFC Tools**.
3. Choose **Write, Add a record, URL**, paste a link from the **NFC stickers** page (or **Orders, Tap links**), and hold the sticker to the back of the phone.
4. Stick the shelf stickers on their bays and the truck stickers at the truck bay.

The links look like this.

| Where you run it | A shelf link looks like |
|---|---|
| Your laptop | `http://192.168.1.16:5180/tap/A1-7` (phone and laptop on the same Wi-Fi) |
| The live site | `https://13-205-10-50.sslip.io/tap/A1-7` |

Touching a sticker opens that link and the tap is sent. Inside the app, **Scan, Turn on the reader** can also read stickers on supported Android phones (this needs HTTPS).

---

## Deploy on AWS Lightsail

Everything runs on one small server. `deploy/aws/docker-compose.yml` starts three containers.

| Container | Image | Job |
|---|---|---|
| `db` | official `mysql:8.4` | The database. Data is kept in a Docker volume, so rebuilds keep it. |
| `backend` | built from `backend/Dockerfile` | The Spring Boot app on port 8080, reachable only inside the private network. |
| `web` | built from `deploy/aws/Dockerfile.web` | Caddy plus the built React files. The only container with public ports (80 and 443). |

### First deployment

1. Create a Lightsail instance: Ubuntu, 2 GB, Mumbai. Attach a **static IP**. Open ports 22, 80 and 443 only.
2. SSH in and install Docker and the Compose plugin.
3. Clone this repository.
4. In `deploy/aws`, copy `.env.example` to `.env` and fill in `DB_PASSWORD` and `SITE_ADDRESS` (your IP with dashes plus `.sslip.io`, for example `13-205-10-50.sslip.io`).
5. Start it:

```bash
cd deploy/aws
sudo docker compose up -d --build
sudo docker compose ps          # all three should say Up
```

6. Open `https://<your-ip-with-dashes>.sslip.io`. Create the manager account, then press **Setup, Reset from now** to load the demo data.

If Docker image downloads fail on a fresh Lightsail server, IPv6 is usually the cause:

```bash
sudo sysctl -w net.ipv6.conf.all.disable_ipv6=1
sudo sysctl -w net.ipv6.conf.default.disable_ipv6=1
```

This setting is lost after a reboot, so run it again if downloads fail later.

### Deploying a change

On your laptop:

```bash
git add backend frontend
git commit -m "Describe the change"
git push
```

On the server:

```bash
cd ~/UPS-WareTwin
git pull
cd deploy/aws
sudo docker compose up -d --build        # add "web" at the end if only the frontend changed
sudo docker compose ps
```

The link does not change. Do a hard refresh in the browser afterwards. The database stays, so do not press Reset unless you want to.

### Cost and clean-up

Lightsail on-demand is billed **by the hour** up to a monthly cap (about 12 dollars for this size). A **stopped** instance is still billed. To stop all charges, delete the instance, the static IP and any snapshots.

### Other hosting files

* `frontend/vercel.json` is for hosting only the frontend on Vercel while the backend runs on a laptop behind a temporary tunnel. The tunnel address changes, so it has to be updated each time.
* `deploy/vercel.full.json` is an experimental two-service layout for hosting both parts on Vercel. The live site does not use it.

---

## API reference

Every call needs `Authorization: Bearer <token>` except the public ones. Workers can use only the rows marked **worker**.

| Area | Endpoints |
|---|---|
| **Health and server** | `GET /api/health` (public), `GET /api/server-info` (laptop Wi-Fi address) |
| **Auth** | `GET /api/auth/status` (public), `POST /api/auth/first-manager` (public, once), `POST /api/auth/login` (public), `POST /api/auth/logout` (worker), `GET /api/auth/me` (worker) |
| **Users** | `POST /api/users` (give a worker a login), `DELETE /api/users/by-worker/{id}` |
| **Layout** | `/api/warehouses`, `/api/floors`, `/api/shelves`, `/api/trucks` (worker read), `/api/workers`: list, create, `DELETE /{id}` |
| **Boxes** | `GET /api/boxes` (worker read), `POST /api/boxes`, `POST /api/boxes/receive`, `DELETE /api/boxes/{id}` |
| **Orders** | `GET /api/orders`, `GET /api/orders/board`, `POST /api/orders`, `POST /api/orders/{id}/release`, `DELETE /api/orders/{id}` |
| **Jobs** | `GET /api/jobs` (worker read), `POST /api/jobs`, `DELETE /api/jobs/{id}`, `GET /api/jobs/{id}/explain` |
| **Tap** | `POST /api/tap` (worker), `GET /api/tap/stickers`, `GET /api/manual-tap` (worker read), `POST /api/manual-tap` (manager) |
| **Breaks** | `POST /api/breaks` (start), `POST /api/breaks/end` (worker) |
| **Crew** | `GET /api/crew`, `GET /api/crew/me` (worker read), `GET /api/crew/rules`, `GET /api/crew/suggest`, `POST /api/crew/assign` |
| **Rules** | `GET /api/settings`, `POST /api/settings`, `POST /api/settings/reset` |
| **Model** | `GET /api/model`, `POST /api/model/train`, `POST /api/model/predict` |
| **Simulation** | `POST /api/sim/day` |
| **Surge** | `GET /api/surge/defaults`, `POST /api/surge/check`, `GET` and `POST /api/surge/plans`, `DELETE /api/surge/plans/{id}` |
| **Alerts** | `GET /api/alerts?warehouseId=` |
| **Past data** | `GET /api/data/summary`, `POST /api/data/generate`, `DELETE /api/data/sample`, `GET /api/data/export` |
| **Demand watch (hidden)** | `POST /api/demand/refresh`, `GET /api/demand/forecast`, `GET`, `POST` and `DELETE /api/demand/signals` |

---

## Every file and what it does

### The shape of the repository

```
UPS-WareTwin/
├── README.md                    this file
├── start-waretwin.bat           one-click local start (Windows)
├── load-demo-data.bat           loads demo data into a running backend
├── seed-demo.mjs                the script behind load-demo-data.bat
├── WareTwin_doc.docx            earlier write-up of the project
├── WareTwin_order_forecast.xlsx 24 months of orders, forecast and model test
├── wayplot_full_doc.docx        write-up of a separate WayPlot idea
│
├── backend/                     Java, Spring Boot, MySQL
│   └── src/main/java/com/waretwin/
│       ├── api/                 REST controllers and login filter
│       ├── crew/                pace, drain, daily minimum, Smart pick, tunable rules
│       ├── ml/                  Random Forest and job-time model
│       ├── model/               database tables
│       ├── plan/                surge planner, demand watch, cost assumptions
│       ├── repo/                database access
│       └── sim/                 the day simulator
│
├── frontend/                    React and Vite
│   ├── src/                     all pages and helpers
│   └── public/                  icons
│
├── deploy/                      AWS server files and Vercel layouts
├── tools/                       script that makes the sample order history
├── docs/                        reports, slides, early screenshots, banner
│
├── index.html, js/, css/        first prototype (static, no backend)
└── design/                      second prototype (static 3D design study)
```

### Backend: `backend/`

<details>
<summary><b>Build and config files</b></summary>

| File | Responsibility |
|---|---|
| `pom.xml` | Maven build: Java 25, Spring Boot 4.1.2, JPA, validation, web, MySQL driver, Apache POI, `spring-security-crypto`. |
| `Dockerfile` | Two stages. Builds the jar with Maven, then runs it on a small Java 25 runtime with memory limits for a 2 GB server. |
| `.dockerignore`, `.gitignore`, `.gitattributes` | Keep build output and editor files out of images and git. |
| `mvnw`, `mvnw.cmd`, `.mvn/wrapper/maven-wrapper.properties` | The Maven wrapper, so no Maven install is needed. |
| `src/main/resources/application.properties` | Database address and password (from `DB_PASSWORD`), auto-update of tables, port. |
| `src/test/.../WareTwinApplicationTests.java` | A basic test that the app starts. |
| `WareTwinApplication.java` | The `main` method. |

</details>

<details>
<summary><b>api/: controllers that answer the browser</b></summary>

| File | Responsibility |
|---|---|
| `AuthController` | First manager, login, logout, "who am I". Bcrypt and random 256-bit tokens. |
| `AuthInterceptor` | Runs before every `/api` call. Checks the token (valid 24 hours) and blocks workers from anything except their few allowed routes. |
| `AuthConfig` | Registers the interceptor. |
| `CorsConfig` | Which web addresses may call the API (localhost, local networks, Vercel and tunnel addresses). |
| `UserController` | Creates and removes a worker's login. |
| `WarehouseController`, `FloorController`, `ShelfController`, `TruckController`, `WorkerController` | Add, list and delete the layout and crew. |
| `BoxController` | List, add and delete boxes, and **receive** boxes from a company onto free spots. |
| `OrderController` | Create orders, release them into jobs, list them for the board, delete them. |
| `JobController` | List, create and delete jobs. |
| `ExplainController` | Explains why a job got its expected time and worker. |
| `TapController` | The heart of the tap flow: reads a sticker code, starts or finishes the right job, saves the tap, retrains the model in the background. Also lists all sticker codes. |
| `ManualTapController` | The manager's switch for the on-screen tap buttons. On by default. |
| `BreakController` | Start and end a worker's break. |
| `CrewController` | Crew list with pace, drain and minimum; the Smart pick suggestion and assignment; the rules in use. |
| `SettingsController` | Read, save and reset the crew rules. Re-applies saved rules at start-up. |
| `ModelController` | Show model accuracy, train it now, predict a time. |
| `SimController` | Runs the day simulator with a chosen scenario. |
| `SurgeController` | Room-and-hands check, default assumptions, saved plans. |
| `AlertController` | Builds the warnings shown on Home and Map. |
| `DataController` | Past data summary, generate or delete sample history, and an Excel export of past jobs. |
| `DemandController` | Endpoints for the hidden Demand watch page. |
| `ServerInfoController` | Tells the frontend the laptop's Wi-Fi address (used for local sticker links). |
| `HealthController` | `GET /api/health` for checks. |

</details>

<details>
<summary><b>crew/, ml/, sim/, plan/: the logic</b></summary>

| File | Responsibility |
|---|---|
| `crew/Rules.java` | Every tunable number in one place: drain points, colour limits, pace limits, wait limits, deadlines, break times. Can be changed at run time and saved. |
| `crew/CrewService.java` | Works out each worker's pace, drain meter, daily minimum, status and review flag. |
| `crew/Assigner.java` | Smart pick. Picks a worker for a job and writes the reason in plain words. |
| `ml/Forest.java` | A small Random Forest regression written from scratch, with feature importance. |
| `ml/TimeModel.java` | Builds training rows from finished jobs, trains and tests the forest, predicts a job time, falls back to the plain rule. |
| `ml/WarehouseGeometry.java` | Walking distance between a box and a truck, and floor numbers. |
| `ml/LayoutSnapshot.java` | A fast in-memory copy of boxes, shelves, floors, trucks and workers for the calculations. |
| `ml/SampleDataService.java` | Generates a believable sample history of jobs and breaks, and removes it again. |
| `sim/DaySimulator.java` | Replays a day in 5-second steps with Smart pick or first-free-worker, breaks, tiredness, late jobs and what-if changes. |
| `plan/SurgeService.java` | Room and hands maths, builds and costs the options, and picks the recommended one. |
| `plan/Assumptions.java` | The cost and capacity numbers the surge planner uses. |
| `plan/DemandService.java` | Demand signals and the older 14-day demand estimate. |
| `plan/LiveResearch.java` | Looks up news and festival rules to create demand signals (used by the hidden Demand watch). |
| `plan/SchemaFix.java` | Widens a few text columns at start-up so long text fits. |

</details>

<details>
<summary><b>model/ and repo/: the tables and how to reach them</b></summary>

`model/` has one file per table: `AppUser`, `AuthToken`, `Box`, `BreakTime`, `DemandSignal`, `Floor`, `Job`, `Order`, `Setting`, `Shelf`, `SurgePlan`, `Tap`, `Truck`, `Warehouse`, `Worker`. See the [data model](#data-model) for what each holds.

`repo/` has one matching interface for each table: `AppUserRepo`, `AuthTokenRepo`, `BoxRepo`, `BreakTimeRepo`, `DemandSignalRepo`, `FloorRepo`, `JobRepo`, `OrderRepo`, `SettingRepo`, `ShelfRepo`, `SurgePlanRepo`, `TapRepo`, `TruckRepo`, `WarehouseRepo` and `WorkerRepo`. They are Spring Data interfaces: the framework writes the database code, and the files only add a few named lookups such as "find the first waiting job for this box".

</details>

### Frontend: `frontend/`

<details>
<summary><b>Setup and config files</b></summary>

| File | Responsibility |
|---|---|
| `package.json`, `package-lock.json` | Dependencies (React 19, Three.js) and scripts: `dev`, `build`, `lint`, `preview`. |
| `vite.config.js` | Dev server on port 5180, network access for phones, and forwarding `/api` to the backend. |
| `index.html` | The page the app loads into. |
| `vercel.json` | Settings for hosting the frontend alone on Vercel. |
| `.oxlintrc.json`, `.gitignore` | Linting rules, ignored files. |
| `README.md` | The stock Vite template note. This root README is the real one. |
| `public/favicon.svg`, `public/icons.svg` | Browser icon and shared icons. |

</details>

<details>
<summary><b>src/: the app shell and helpers</b></summary>

| File | Responsibility |
|---|---|
| `main.jsx` | Starts React. |
| `App.jsx` | The shell: left menu, page switching by the `#hash`, login check, and the worker-phone route (`/tap/CODE`, `/phone`). |
| `api.js` | One small wrapper for every server call. Adds the login token and logs out on a 401. |
| `Login.jsx` | Manager and worker login, and creating the first manager. |
| `layout.js` | Loads all layout lists in one go and remembers which warehouse is selected. |
| `dayplan.js` | Turns the orders board into the plan for a day. |
| `ui.jsx` | Small shared helpers: colours per company, date and time formatting, step illustrations. |
| `art2d.jsx` | The small drawn illustrations used on the Help and order pages. |
| `glass.jsx` | The liquid-glass card effect and animated counting numbers. |
| `Guide.jsx`, `guides.js` | The "Quick steps" panel on each page, and the text it shows. |
| `EntityTab.jsx` | The generic add, list and delete table used by Setup for floors, shelves, boxes, trucks and workers. |
| `resetDemoData.js` | The script behind **Reset from now**: rebuilds the sample catalogue, orders and 30 days of history through the API. |
| `warehouse3d.js` | The Three.js 3D warehouse used by the Map: racks, trucks, workers, camera. |
| `forecastModel.js` | The Holt-Winters model, grid search, test split and advice rules for the Order forecast. |
| `data/order-history.csv` | 24 months of sample orders for 6 companies. |
| `assets/hero.png`, `react.svg`, `vite.svg` | Images that came with the Vite template. |

</details>

<details>
<summary><b>src/: pages</b></summary>

| File | Page |
|---|---|
| `Dashboard.jsx` | Home: today's orders, needs attention, crew right now. |
| `Orders.jsx` | Orders: create, release with Smart pick or first to tap or a named worker, progress steps, tap links. |
| `Stock.jsx` | Stock: all boxes by company and place, and receiving new boxes. |
| `Map.jsx` | Map: 3D warehouse, job details, worker list, alerts. |
| `Crew.jsx` | Crew: pace, drain, daily minimum, review flag, and a panel that explains the rules in use. |
| `Tomorrow.jsx` | Tomorrow: the day replay result, charts and advice. |
| `Replay.jsx` | The animated replay of a simulated day, used by Tomorrow and the what-if tests. |
| `Surge.jsx` | Surge planner: room and hands check with costed options. |
| `Scenario.jsx` | The "test a change" tool inside the Surge planner, including the automatic fixes. |
| `Forecast.jsx` | Order forecast: monthly chart, company by company advice, model test table. |
| `Stickers.jsx` | NFC stickers: the link for every shelf and truck sticker. |
| `PastData.jsx` | Past data: the jobs the model learned from, per-worker comparison, CSV download of the rows. |
| `Setup.jsx` | Setup: warehouses, layout tabs, worker logins, plus the two cards below. |
| `ResetDemo.jsx` | The **Reset from now** card on Setup. |
| `ManualTap.jsx` | The **Tap buttons for workers** switch on Setup (manager only). |
| `Phone.jsx` | The worker phone: my jobs, scan, history, me. Reads stickers and sends taps. |
| `HelpPage.jsx` | How it works, in four steps. |
| `Demand.jsx` | The hidden Demand watch page (route `#demand`, not in the menu). |
| `Jobs.jsx`, `Explain.jsx` | The old Jobs page and its "why this job" panel. Not used by the app any more. |

</details>

<details>
<summary><b>src/: styles</b></summary>

| File | Responsibility |
|---|---|
| `index.css` | Base reset and fonts. |
| `App.css` | Main layout, menu, cards, tables, buttons. |
| `theme.css` | Colours and surfaces. |
| `polish.css`, `refine.css` | Fine-tuning of spacing, hover states and small details. |
| `motion.css` | Animations and transitions. |
| `forecast.css` | Styles for the Order forecast page. |

</details>

### Deploy, tools and scripts

| File | Responsibility |
|---|---|
| `deploy/aws/docker-compose.yml` | The three containers (`db`, `backend`, `web`), their private network, health check, ports, volumes and restart rule. |
| `deploy/aws/Dockerfile.web` | Builds the React app with Node, then copies it into a Caddy image. |
| `deploy/aws/Caddyfile` | Caddy rules: compress, send `/api/*` to the backend, serve everything else from the built site. |
| `deploy/aws/.env.example` | Template for the server's `.env` (`DB_PASSWORD`, `SITE_ADDRESS`). The real `.env` is never committed. |
| `deploy/aws/gitignore-hint.txt` | A reminder of what must stay out of git. |
| `deploy/vercel.full.json` | Experimental two-service Vercel layout. |
| `tools/make-history.mjs` | Makes `order-history.csv` with a fixed random seed: base level, growth and a yearly pattern per company. |
| `seed-demo.mjs` | Loads the company catalogue, workers, trucks and orders into a running backend through the API. |
| `start-waretwin.bat` | Starts the backend and frontend on Windows and opens the browser. |
| `load-demo-data.bat` | Asks for the manager login and runs `seed-demo.mjs`. |
| `.claude/launch.json` | Dev-server launch settings for the editor. |
| `.gitignore` | Keeps `node_modules`, `dist`, `.env`, logs, SQL dumps and local scratch folders out of git. |

### Documents and earlier prototypes

| Path | What it is |
|---|---|
| `docs/WareTwin_Presentation.pptx` | An earlier presentation. |
| `docs/WareTwin_Documentation.docx`, `_v2`, `_v3`, `_v4` | The written documentation, one file per version. |
| `docs/CREW PROFILE.png`, `DEMAND PREDICITON.png`, `JOB DESK.png`, `LOGIN PAGE.png`, `MAP.png`, `PHONE NFC.png`, `PLANNER.png`, `SHIFTS AND BREAKS.png` | **Early screenshots** of an older version of the interface. The current menu is different, so use them only as history. |
| `docs/assets/banner.svg` | The banner at the top of this README. |
| `WareTwin_doc.docx` | The first project write-up, about a parcel hub with five zones. |
| `WareTwin_order_forecast.xlsx` | The sample order history, forecast and model test. |
| `wayplot_full_doc.docx` | A separate write-up of an idea called WayPlot. Not part of this app. |
| `index.html`, `js/`, `css/` | **First prototype.** A static page that simulates a parcel hub. No backend. Open with `python -m http.server 5173`. Files below. |
| `design/` | **Second prototype.** A static 3D design study of the interface. No backend. Files below. |

<details>
<summary><b>First prototype files</b></summary>

| File | Responsibility |
|---|---|
| `index.html` | The page and its header. |
| `css/styles.css` | Its styles. |
| `js/engine.js` | The simulation engine: five zones (Inbound Dock, Receiving, Sorting, Staging, Outbound), queues and truck departures. |
| `js/main.js` | Starts the app, switches views, runs the clock. |
| `js/ui.js` | Small helpers for building the page and drawing SVG. |
| `js/views.js` | The six views: live, scan, parcels, what-if, analytics and guide. |

</details>

<details>
<summary><b>Second prototype files</b></summary>

| File | Responsibility |
|---|---|
| `design/index.html`, `design/css/style.css` | The page and its styles. |
| `design/js/core.js` | Shared helpers, the left menu and app state. |
| `design/js/main.js` | Wires the menu and the sign-out button. |
| `design/js/warehouse3d.js` | The 3D warehouse scene. |
| `design/js/view-map.js` | The Map view. |
| `design/js/view-ops.js` | Job desk, Crew and Worker phone views. |
| `design/js/view-plan.js` | Shifts and breaks, Tracker, Tomorrow, Demand watch and Surge planner views. |
| `design/js/view-sys.js` | Login, Data and model, Assumptions and Style guide views. |
| `design/js/vendor/three.min.js`, `OrbitControls.js` | The Three.js library and its camera controls, copied in so the prototype works offline. |

</details>

---

## A suggested demo flow

1. **Before you start:** open **Setup, Reset from now**, wait for "Done", and keep the page open until then.
2. **Home:** orders waiting, running and done.
3. **Orders:** release an order with Smart pick and read the reason it gives.
4. **Phone:** log in as a worker, touch the shelf sticker, then the truck sticker. Watch the job move on Home and the worker move on the **Map**.
5. **Crew:** pace, drain meter and daily minimum.
6. **Tomorrow:** will the day fit? Play the replay.
7. **Order forecast:** the next four months, the model test, and the Excel file.
8. **Surge planner:** a big batch, then "workers on leave" and the automatic fixes.

---

## Honest limits and next steps

* The job history and the order history are **sample data**. The methods are real, but the numbers do not describe a real company yet.
* The live site is **demo grade**: one server, no backups, no monitoring.
* Login lockout, an audit log and a password reset are not built.
* The Order forecast has only 24 months of history per company, which is the minimum for a yearly pattern. Sudden events are not seen by the model.
* The advice thresholds (15 percent up, 13 percent down, drain limits, cost numbers) are rules we chose, not learned.
* Some code is kept but not in the menu: `Demand.jsx`, `Jobs.jsx`, `Explain.jsx` and the matching backend parts.
* Next steps worth doing: real NFC photos in the docs, fresh screenshots of the current interface, and backups for the database.

---

<div align="center">

Built for **UPS 2026**. Track, predict, advise.

</div>
