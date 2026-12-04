# Контрольная точка баланса MVP-01

Дата: 04.12.2026. Node.js 22.16.0, Windows x64, шаг 1/60 с.
config.js и правила боя не менялись. Малые выборки — ориентир для GAME-01.

Команды запуска (JSON включены в Git как запрошенная контрольная точка):

```powershell
node scripts/simulate.mjs --seed=20261204 --runs=5 --bots=still,circle,poor,casual,expert --upg=balanced,speed,health,power --jobs=4 --out=docs/balance-levels.json
node scripts/simulate.mjs --boss --seed=20261204 --runs=5 --bots=casual,expert --jobs=2 --out=docs/balance-bosses.json
node scripts/simulate.mjs --seed=20261205 --runs=10 --levels=8,10 --bots=casual,expert --jobs=2 --out=docs/balance-hard.json
```

## balance-levels

[Полный JSON](balance-levels.json): 200 сценариев, 1000 прогонов, таймаутов 0.

| Бот / прокачка | Уровень | Победы % | Среднее время побед, с | Среднее время всех попыток, с | Босс в победах, с | Поражения волна / босс |
|---|---|---|---|---|---|---|
| still / balanced | 1 | 0 | — | 33.9 | — | 1 / 4 |
| still / balanced | 2 | 0 | — | 16.4 | — | 5 / 0 |
| still / balanced | 3 | 0 | — | 19.0 | — | 5 / 0 |
| still / balanced | 4 | 0 | — | 18.0 | — | 5 / 0 |
| still / balanced | 5 | 0 | — | 18.1 | — | 5 / 0 |
| still / balanced | 6 | 0 | — | 18.3 | — | 5 / 0 |
| still / balanced | 7 | 0 | — | 17.4 | — | 5 / 0 |
| still / balanced | 8 | 0 | — | 19.3 | — | 5 / 0 |
| still / balanced | 9 | 0 | — | 19.5 | — | 5 / 0 |
| still / balanced | 10 | 0 | — | 18.8 | — | 5 / 0 |
| still / speed | 1 | 0 | — | 24.1 | — | 3 / 2 |
| still / speed | 2 | 0 | — | 16.6 | — | 5 / 0 |
| still / speed | 3 | 0 | — | 16.7 | — | 5 / 0 |
| still / speed | 4 | 0 | — | 14.3 | — | 5 / 0 |
| still / speed | 5 | 0 | — | 16.5 | — | 5 / 0 |
| still / speed | 6 | 0 | — | 19.3 | — | 5 / 0 |
| still / speed | 7 | 0 | — | 20.1 | — | 5 / 0 |
| still / speed | 8 | 0 | — | 19.6 | — | 5 / 0 |
| still / speed | 9 | 0 | — | 19.8 | — | 5 / 0 |
| still / speed | 10 | 0 | — | 18.6 | — | 5 / 0 |
| still / health | 1 | 0 | — | 30.7 | — | 2 / 3 |
| still / health | 2 | 0 | — | 20.0 | — | 5 / 0 |
| still / health | 3 | 0 | — | 22.1 | — | 5 / 0 |
| still / health | 4 | 0 | — | 23.9 | — | 5 / 0 |
| still / health | 5 | 0 | — | 21.1 | — | 5 / 0 |
| still / health | 6 | 0 | — | 21.3 | — | 5 / 0 |
| still / health | 7 | 0 | — | 20.6 | — | 5 / 0 |
| still / health | 8 | 0 | — | 21.0 | — | 5 / 0 |
| still / health | 9 | 0 | — | 19.3 | — | 5 / 0 |
| still / health | 10 | 0 | — | 19.0 | — | 5 / 0 |
| still / power | 1 | 0 | — | 29.9 | — | 2 / 3 |
| still / power | 2 | 0 | — | 17.7 | — | 5 / 0 |
| still / power | 3 | 0 | — | 16.2 | — | 5 / 0 |
| still / power | 4 | 0 | — | 15.8 | — | 5 / 0 |
| still / power | 5 | 0 | — | 15.4 | — | 5 / 0 |
| still / power | 6 | 0 | — | 14.7 | — | 5 / 0 |
| still / power | 7 | 0 | — | 14.1 | — | 5 / 0 |
| still / power | 8 | 0 | — | 16.3 | — | 5 / 0 |
| still / power | 9 | 0 | — | 17.7 | — | 5 / 0 |
| still / power | 10 | 0 | — | 18.1 | — | 5 / 0 |
| circle / balanced | 1 | 80 | 78.1 | 75.0 | 54.5 | 0 / 1 |
| circle / balanced | 2 | 0 | — | 76.2 | — | 0 / 5 |
| circle / balanced | 3 | 0 | — | 68.5 | — | 0 / 5 |
| circle / balanced | 4 | 0 | — | 62.9 | — | 1 / 4 |
| circle / balanced | 5 | 0 | — | 72.0 | — | 1 / 4 |
| circle / balanced | 6 | 0 | — | 75.9 | — | 2 / 3 |
| circle / balanced | 7 | 0 | — | 67.9 | — | 3 / 2 |
| circle / balanced | 8 | 0 | — | 68.2 | — | 4 / 1 |
| circle / balanced | 9 | 0 | — | 59.5 | — | 5 / 0 |
| circle / balanced | 10 | 0 | — | 69.1 | — | 5 / 0 |
| circle / speed | 1 | 60 | 83.0 | 78.3 | 58.3 | 0 / 2 |
| circle / speed | 2 | 0 | — | 79.6 | — | 0 / 5 |
| circle / speed | 3 | 0 | — | 79.2 | — | 0 / 5 |
| circle / speed | 4 | 0 | — | 72.7 | — | 3 / 2 |
| circle / speed | 5 | 0 | — | 80.1 | — | 3 / 2 |
| circle / speed | 6 | 0 | — | 85.5 | — | 4 / 1 |
| circle / speed | 7 | 0 | — | 122.9 | — | 2 / 3 |
| circle / speed | 8 | 0 | — | 93.5 | — | 3 / 2 |
| circle / speed | 9 | 0 | — | 66.7 | — | 5 / 0 |
| circle / speed | 10 | 0 | — | 56.6 | — | 5 / 0 |
| circle / health | 1 | 60 | 82.9 | 79.9 | 57.7 | 0 / 2 |
| circle / health | 2 | 0 | — | 94.4 | — | 0 / 5 |
| circle / health | 3 | 0 | — | 82.5 | — | 0 / 5 |
| circle / health | 4 | 0 | — | 109.3 | — | 1 / 4 |
| circle / health | 5 | 0 | — | 65.9 | — | 3 / 2 |
| circle / health | 6 | 0 | — | 49.6 | — | 4 / 1 |
| circle / health | 7 | 0 | — | 46.9 | — | 5 / 0 |
| circle / health | 8 | 0 | — | 57.1 | — | 5 / 0 |
| circle / health | 9 | 0 | — | 70.9 | — | 4 / 1 |
| circle / health | 10 | 0 | — | 61.1 | — | 5 / 0 |
| circle / power | 1 | 80 | 82.5 | 85.0 | 57.7 | 0 / 1 |
| circle / power | 2 | 20 | 73.3 | 64.9 | 37.4 | 0 / 4 |
| circle / power | 3 | 40 | 56.9 | 57.0 | 23.2 | 0 / 3 |
| circle / power | 4 | 60 | 70.5 | 60.5 | 29.7 | 1 / 1 |
| circle / power | 5 | 0 | — | 27.2 | — | 5 / 0 |
| circle / power | 6 | 0 | — | 37.2 | — | 5 / 0 |
| circle / power | 7 | 0 | — | 32.2 | — | 5 / 0 |
| circle / power | 8 | 0 | — | 41.4 | — | 5 / 0 |
| circle / power | 9 | 0 | — | 55.1 | — | 5 / 0 |
| circle / power | 10 | 0 | — | 75.9 | — | 4 / 1 |
| poor / balanced | 1 | 100 | 49.2 | 49.2 | 26.0 | 0 / 0 |
| poor / balanced | 2 | 100 | 74.9 | 74.9 | 31.7 | 0 / 0 |
| poor / balanced | 3 | 80 | 74.9 | 72.5 | 31.3 | 0 / 1 |
| poor / balanced | 4 | 20 | 86.2 | 61.4 | 33.7 | 2 / 2 |
| poor / balanced | 5 | 0 | — | 71.7 | — | 1 / 4 |
| poor / balanced | 6 | 0 | — | 47.4 | — | 5 / 0 |
| poor / balanced | 7 | 20 | 121.0 | 74.7 | 46.3 | 3 / 1 |
| poor / balanced | 8 | 0 | — | 73.1 | — | 4 / 1 |
| poor / balanced | 9 | 0 | — | 62.3 | — | 5 / 0 |
| poor / balanced | 10 | 0 | — | 76.2 | — | 5 / 0 |
| poor / speed | 1 | 100 | 50.3 | 50.3 | 27.0 | 0 / 0 |
| poor / speed | 2 | 80 | 72.4 | 64.3 | 28.8 | 1 / 0 |
| poor / speed | 3 | 60 | 90.4 | 70.2 | 35.7 | 2 / 0 |
| poor / speed | 4 | 0 | — | 56.6 | — | 4 / 1 |
| poor / speed | 5 | 0 | — | 46.0 | — | 5 / 0 |
| poor / speed | 6 | 0 | — | 62.2 | — | 5 / 0 |
| poor / speed | 7 | 0 | — | 56.9 | — | 5 / 0 |
| poor / speed | 8 | 0 | — | 71.9 | — | 5 / 0 |
| poor / speed | 9 | 0 | — | 56.4 | — | 5 / 0 |
| poor / speed | 10 | 0 | — | 66.1 | — | 5 / 0 |
| poor / health | 1 | 100 | 51.5 | 51.5 | 28.5 | 0 / 0 |
| poor / health | 2 | 80 | 73.6 | 64.2 | 30.1 | 1 / 0 |
| poor / health | 3 | 60 | 91.6 | 79.7 | 36.6 | 1 / 1 |
| poor / health | 4 | 0 | — | 86.0 | — | 1 / 4 |
| poor / health | 5 | 40 | 97.4 | 82.4 | 33.0 | 1 / 2 |
| poor / health | 6 | 0 | — | 81.0 | — | 1 / 4 |
| poor / health | 7 | 60 | 104.7 | 84.8 | 36.4 | 2 / 0 |
| poor / health | 8 | 20 | 120.9 | 84.4 | 37.8 | 3 / 1 |
| poor / health | 9 | 0 | — | 61.8 | — | 5 / 0 |
| poor / health | 10 | 0 | — | 55.4 | — | 5 / 0 |
| poor / power | 1 | 100 | 49.3 | 49.3 | 26.0 | 0 / 0 |
| poor / power | 2 | 100 | 59.7 | 59.7 | 24.7 | 0 / 0 |
| poor / power | 3 | 100 | 55.2 | 55.2 | 22.1 | 0 / 0 |
| poor / power | 4 | 40 | 60.3 | 46.5 | 20.3 | 2 / 1 |
| poor / power | 5 | 60 | 71.4 | 60.5 | 23.2 | 1 / 1 |
| poor / power | 6 | 0 | — | 42.4 | — | 4 / 1 |
| poor / power | 7 | 0 | — | 35.4 | — | 5 / 0 |
| poor / power | 8 | 0 | — | 42.9 | — | 5 / 0 |
| poor / power | 9 | 0 | — | 63.7 | — | 5 / 0 |
| poor / power | 10 | 0 | — | 55.1 | — | 5 / 0 |
| casual / balanced | 1 | 100 | 49.0 | 49.0 | 25.7 | 0 / 0 |
| casual / balanced | 2 | 100 | 73.5 | 73.5 | 30.1 | 0 / 0 |
| casual / balanced | 3 | 100 | 74.5 | 74.5 | 30.6 | 0 / 0 |
| casual / balanced | 4 | 100 | 84.4 | 84.4 | 31.4 | 0 / 0 |
| casual / balanced | 5 | 100 | 97.1 | 97.1 | 32.9 | 0 / 0 |
| casual / balanced | 6 | 80 | 111.0 | 109.7 | 39.4 | 0 / 1 |
| casual / balanced | 7 | 100 | 115.9 | 115.9 | 42.0 | 0 / 0 |
| casual / balanced | 8 | 80 | 135.0 | 121.4 | 42.5 | 1 / 0 |
| casual / balanced | 9 | 40 | 143.8 | 121.2 | 46.1 | 1 / 2 |
| casual / balanced | 10 | 20 | 173.6 | 156.0 | 63.8 | 0 / 4 |
| casual / speed | 1 | 100 | 49.0 | 49.0 | 26.1 | 0 / 0 |
| casual / speed | 2 | 100 | 72.9 | 72.9 | 29.9 | 0 / 0 |
| casual / speed | 3 | 100 | 89.3 | 89.3 | 34.8 | 0 / 0 |
| casual / speed | 4 | 20 | 115.6 | 74.8 | 45.7 | 3 / 1 |
| casual / speed | 5 | 60 | 130.0 | 106.1 | 43.7 | 2 / 0 |
| casual / speed | 6 | 20 | 164.7 | 128.1 | 60.3 | 1 / 3 |
| casual / speed | 7 | 60 | 196.2 | 171.3 | 76.3 | 1 / 1 |
| casual / speed | 8 | 60 | 162.6 | 145.6 | 53.0 | 1 / 1 |
| casual / speed | 9 | 40 | 167.1 | 124.0 | 50.5 | 3 / 0 |
| casual / speed | 10 | 60 | 174.2 | 143.3 | 64.8 | 1 / 1 |
| casual / health | 1 | 100 | 49.1 | 49.1 | 26.0 | 0 / 0 |
| casual / health | 2 | 100 | 74.1 | 74.1 | 30.9 | 0 / 0 |
| casual / health | 3 | 100 | 89.7 | 89.7 | 35.0 | 0 / 0 |
| casual / health | 4 | 100 | 115.4 | 115.4 | 44.9 | 0 / 0 |
| casual / health | 5 | 100 | 96.9 | 96.9 | 33.0 | 0 / 0 |
| casual / health | 6 | 100 | 98.7 | 98.7 | 34.6 | 0 / 0 |
| casual / health | 7 | 100 | 102.7 | 102.7 | 34.6 | 0 / 0 |
| casual / health | 8 | 100 | 119.9 | 119.9 | 36.9 | 0 / 0 |
| casual / health | 9 | 40 | 141.2 | 128.4 | 43.6 | 1 / 2 |
| casual / health | 10 | 20 | 173.7 | 133.8 | 64.3 | 2 / 2 |
| casual / power | 1 | 100 | 48.9 | 48.9 | 26.1 | 0 / 0 |
| casual / power | 2 | 100 | 57.4 | 57.4 | 22.8 | 0 / 0 |
| casual / power | 3 | 100 | 55.3 | 55.3 | 22.2 | 0 / 0 |
| casual / power | 4 | 100 | 61.5 | 61.5 | 21.7 | 0 / 0 |
| casual / power | 5 | 80 | 71.2 | 64.7 | 22.8 | 1 / 0 |
| casual / power | 6 | 40 | 89.6 | 68.4 | 30.5 | 2 / 1 |
| casual / power | 7 | 40 | 105.3 | 96.5 | 37.0 | 0 / 3 |
| casual / power | 8 | 0 | — | 61.5 | — | 5 / 0 |
| casual / power | 9 | 60 | 141.3 | 129.0 | 43.0 | 1 / 1 |
| casual / power | 10 | 20 | 173.2 | 120.7 | 64.5 | 3 / 1 |
| expert / balanced | 1 | 100 | 48.6 | 48.6 | 25.7 | 0 / 0 |
| expert / balanced | 2 | 100 | 71.9 | 71.9 | 28.8 | 0 / 0 |
| expert / balanced | 3 | 100 | 74.1 | 74.1 | 30.5 | 0 / 0 |
| expert / balanced | 4 | 100 | 83.7 | 83.7 | 30.9 | 0 / 0 |
| expert / balanced | 5 | 100 | 97.3 | 97.3 | 33.6 | 0 / 0 |
| expert / balanced | 6 | 100 | 109.5 | 109.5 | 38.0 | 0 / 0 |
| expert / balanced | 7 | 100 | 114.7 | 114.7 | 40.9 | 0 / 0 |
| expert / balanced | 8 | 100 | 135.4 | 135.4 | 42.9 | 0 / 0 |
| expert / balanced | 9 | 100 | 143.8 | 143.8 | 45.9 | 0 / 0 |
| expert / balanced | 10 | 100 | 172.4 | 172.4 | 63.3 | 0 / 0 |
| expert / speed | 1 | 100 | 48.4 | 48.4 | 25.6 | 0 / 0 |
| expert / speed | 2 | 100 | 71.8 | 71.8 | 28.8 | 0 / 0 |
| expert / speed | 3 | 100 | 89.3 | 89.3 | 34.9 | 0 / 0 |
| expert / speed | 4 | 100 | 111.5 | 111.5 | 41.4 | 0 / 0 |
| expert / speed | 5 | 20 | 129.4 | 97.0 | 43.2 | 3 / 1 |
| expert / speed | 6 | 60 | 160.4 | 155.7 | 57.3 | 0 / 2 |
| expert / speed | 7 | 100 | 192.3 | 192.3 | 73.1 | 0 / 0 |
| expert / speed | 8 | 100 | 161.4 | 161.4 | 52.3 | 0 / 0 |
| expert / speed | 9 | 100 | 167.9 | 167.9 | 51.3 | 0 / 0 |
| expert / speed | 10 | 80 | 171.3 | 169.0 | 61.8 | 0 / 1 |
| expert / health | 1 | 100 | 48.5 | 48.5 | 25.6 | 0 / 0 |
| expert / health | 2 | 100 | 71.9 | 71.9 | 28.9 | 0 / 0 |
| expert / health | 3 | 100 | 88.9 | 88.9 | 34.7 | 0 / 0 |
| expert / health | 4 | 100 | 112.1 | 112.1 | 41.7 | 0 / 0 |
| expert / health | 5 | 100 | 96.4 | 96.4 | 32.5 | 0 / 0 |
| expert / health | 6 | 100 | 98.4 | 98.4 | 34.6 | 0 / 0 |
| expert / health | 7 | 100 | 102.0 | 102.0 | 34.5 | 0 / 0 |
| expert / health | 8 | 100 | 119.2 | 119.2 | 36.7 | 0 / 0 |
| expert / health | 9 | 100 | 139.4 | 139.4 | 41.1 | 0 / 0 |
| expert / health | 10 | 100 | 171.3 | 171.3 | 62.4 | 0 / 0 |
| expert / power | 1 | 100 | 48.5 | 48.5 | 25.7 | 0 / 0 |
| expert / power | 2 | 100 | 56.8 | 56.8 | 22.4 | 0 / 0 |
| expert / power | 3 | 100 | 55.1 | 55.1 | 22.0 | 0 / 0 |
| expert / power | 4 | 100 | 60.5 | 60.5 | 20.8 | 0 / 0 |
| expert / power | 5 | 100 | 71.1 | 71.1 | 22.9 | 0 / 0 |
| expert / power | 6 | 100 | 88.7 | 88.7 | 29.8 | 0 / 0 |
| expert / power | 7 | 100 | 102.1 | 102.1 | 34.5 | 0 / 0 |
| expert / power | 8 | 80 | 119.6 | 114.1 | 36.6 | 0 / 1 |
| expert / power | 9 | 100 | 140.9 | 140.9 | 43.2 | 0 / 0 |
| expert / power | 10 | 80 | 172.6 | 170.6 | 63.7 | 0 / 1 |

Суммарный урон по источникам (все сценарии, не сравнение частот атак): candy: 119384; throw: 43264; contact: 8627; ring: 3371; wall: 1467; spiral: 452; avalanche: 301; dash: 80; snowfall: 52; shock: 30.

## balance-bosses

[Полный JSON](balance-bosses.json): 20 сценариев, 100 прогонов, таймаутов 0.

| Бот / прокачка | Уровень | Победы % | Среднее время побед, с | Среднее время всех попыток, с | Босс в победах, с | Поражения волна / босс |
|---|---|---|---|---|---|---|
| casual / balanced | 1 | 100 | 22.2 | 22.2 | 22.2 | — |
| casual / balanced | 2 | 100 | 24.4 | 24.4 | 24.4 | — |
| casual / balanced | 3 | 100 | 27.7 | 27.7 | 27.7 | — |
| casual / balanced | 4 | 100 | 28.0 | 28.0 | 28.0 | — |
| casual / balanced | 5 | 100 | 29.2 | 29.2 | 29.2 | — |
| casual / balanced | 6 | 60 | 35.0 | 33.7 | 35.0 | — |
| casual / balanced | 7 | 100 | 39.0 | 39.0 | 39.0 | — |
| casual / balanced | 8 | 60 | 39.4 | 36.6 | 39.4 | — |
| casual / balanced | 9 | 60 | 42.2 | 38.7 | 42.2 | — |
| casual / balanced | 10 | 20 | 62.4 | 46.9 | 62.4 | — |
| expert / balanced | 1 | 100 | 22.1 | 22.1 | 22.1 | — |
| expert / balanced | 2 | 100 | 25.5 | 25.5 | 25.5 | — |
| expert / balanced | 3 | 100 | 26.9 | 26.9 | 26.9 | — |
| expert / balanced | 4 | 100 | 27.5 | 27.5 | 27.5 | — |
| expert / balanced | 5 | 100 | 29.5 | 29.5 | 29.5 | — |
| expert / balanced | 6 | 100 | 34.7 | 34.7 | 34.7 | — |
| expert / balanced | 7 | 100 | 37.7 | 37.7 | 37.7 | — |
| expert / balanced | 8 | 100 | 38.4 | 38.4 | 38.4 | — |
| expert / balanced | 9 | 100 | 42.2 | 42.2 | 42.2 | — |
| expert / balanced | 10 | 100 | 58.9 | 58.9 | 58.9 | — |

Суммарный урон по источникам (все сценарии, не сравнение частот атак): throw: 8758; contact: 78; snowfall: 43; ring: 33; spiral: 33.

## balance-hard

[Полный JSON](balance-hard.json): 4 сценариев, 40 прогонов, таймаутов 0.

| Бот / прокачка | Уровень | Победы % | Среднее время побед, с | Среднее время всех попыток, с | Босс в победах, с | Поражения волна / босс |
|---|---|---|---|---|---|---|
| casual / balanced | 8 | 70 | 135.8 | 128.1 | 43.1 | 1 / 2 |
| casual / balanced | 10 | 60 | 174.1 | 137.8 | 64.7 | 4 / 0 |
| expert / balanced | 8 | 100 | 135.5 | 135.5 | 42.9 | 0 / 0 |
| expert / balanced | 10 | 90 | 172.0 | 169.5 | 62.7 | 0 / 1 |

Суммарный урон по источникам (все сценарии, не сравнение частот атак): candy: 6372; throw: 5430; contact: 626; wall: 33.

## Интерпретация

Всего 1140 прогонов. Боты проходят независимые уровни с заранее заданной прокачкой,
а не кампанию с адаптацией к поражениям. Бои с боссами стартуют с полным HP, из центра.
Результаты зависят от seed и профиля; 5–10 прогонов недостаточно для точной оценки процента побед.
На дополнительном seed casual: уровень 8 — 70%, уровень 10 — 60%; expert — 100% и 90%.
В основной матрице casual/balanced на уровне 9 — 40%, на 10 — 20%. Это повод для
живого теста 8–10, а не техническое доказательство необходимости ослабления.
Таймаутов нет. Полные JSON содержат seed, профиль, стратегию, длительности, урон,
аптечки, поражения по фазам, максимумы конфет и применения способностей для боссов.

Арена 920; игрок 180/100/18/280 → 252/190/36/430; 18 ячеек; HP боссов:
560/620/800/850/1000/1300/1500/1650/1800/2700. Точные остальные параметры — config.js.
