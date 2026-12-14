# Familiar

## Setup

```sh
pnpm install
```

`.env`:

```env
TYPESAFE_API_KEY=...
ANTHROPIC_API_KEY=...
```

## All-in-One (Docker + Broadcast + Alpha & Beta)

```sh
pnpm live
pnpm live -- --reset
```

## Docker (Server + Camera)

```sh
pnpm docker:up
pnpm docker:reset
pnpm docker:status
pnpm docker:stop
pnpm docker:stop -- --all
```

## Broadcast (`http://localhost:4321`)

```sh
pnpm broadcast
```

## Bots

```sh
pnpm start -- --host localhost --port 25565 --name Alpha --engine jev --planner claude
pnpm start -- --host localhost --port 25565 --name Beta  --engine jev --planner claude
```

## Test

```sh
pnpm lint
pnpm test
```
