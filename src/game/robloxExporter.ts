import { BuiltCourse } from './course';
import { STAGES } from './types';

export interface RobloxExportOptions {
  includeLeaderstats: boolean;
  includeSounds: boolean;
  includeAtmosphere: boolean;
  includeBuildings: boolean;
  scale: number;
}

function hexToRgb(hex: number): [number, number, number] {
  const r = (hex >> 16) & 255;
  const g = (hex >> 8) & 255;
  const b = hex & 255;
  return [r, g, b];
}

function fmt(n: number): string {
  return Number(n.toFixed(2)).toString();
}

/**
 * Generates a COMPLETE, copy-paste-ready Roblox Studio Server Script (Luau)
 * containing:
 *  - All 20 curved stages (platforms, lava, bounce, boost, ice, crumble, moving)
 *  - All buildings (Start Pavilion, Watchtowers, Glass Windows, Pagoda Roofs, Lanterns, Olymp Temple Pillars)
 *  - All multi-part Checkpoint Gates (pillars, crossbar, glowing neon crystal, stage billboard)
 *  - All Sky Archways
 *  - All Scenic Floating Islands + Blocky Trees
 *  - All 6 Olymp-Gipfel Banner Flagpoles
 *  - Multi-part rotating Golden Trophy Crown with gems & halo
 *  - All drifting Clouds
 *  - All Spinning Sweepers & Collectible Coins
 *  - Leaderstats, Sounds, Lighting, Ocean & Victory Fireworks!
 */
export function generateRobloxServerScript(
  course: BuiltCourse,
  options: RobloxExportOptions,
): string {
  const S = options.scale;
  const yOffset = 20;

  const platformLines: string[] = [];
  for (const p of course.platforms) {
    if (p.kind === 'checkpoint') {
      const stageNum = p.stageIndex || 1;
      const [r, g, b] = hexToRgb(stageNum === 1 ? 0x10b981 : 0x38bdf8);
      platformLines.push(
        `\t{ kind = "checkpoint", stage = ${stageNum}, pos = Vector3.new(${fmt(p.basePos.x * S)}, ${fmt(p.basePos.y * S + yOffset)}, ${fmt(p.basePos.z * S)}), yaw = ${fmt(p.yaw)}, size = Vector3.new(${fmt(p.half.x * 2 * S)}, ${fmt(Math.max(0.5, p.half.y * 2 * S * 0.25))}, ${fmt(p.half.z * 2 * S)}), color = Color3.fromRGB(${r}, ${g}, ${b}) },`,
      );
      continue;
    }

    const [r, g, b] = hexToRgb(p.colorHex);
    const px = fmt(p.basePos.x * S);
    const py = fmt(p.basePos.y * S + yOffset);
    const pz = fmt(p.basePos.z * S);
    const sx = fmt(p.half.x * 2 * S);
    const sy = fmt(p.half.y * 2 * S);
    const sz = fmt(p.half.z * 2 * S);

    const extras: string[] = [];
    if (p.yaw !== 0) extras.push(`yaw = ${fmt(p.yaw)}`);
    if (p.hasCurbs) {
      const [cr, cg, cb] = hexToRgb(p.curbColorHex ?? 0xfef08a);
      extras.push(`curb = Color3.fromRGB(${cr}, ${cg}, ${cb})`);
    }
    if (p.kind === 'moving' && p.moveAxis && p.moveAmp && p.moveSpeed) {
      extras.push(
        `axis = Vector3.new(${fmt(p.moveAxis.x)}, ${fmt(p.moveAxis.y)}, ${fmt(p.moveAxis.z)}), amp = ${fmt(p.moveAmp * S)}, speed = ${fmt(p.moveSpeed)}, phase = ${fmt(p.movePhase || 0)}`,
      );
    } else if (p.kind === 'bounce') {
      extras.push(`bounce = ${fmt((p.bounceVel || 22) * S * 1.1)}`);
    } else if (p.kind === 'boost') {
      extras.push(`boost = ${fmt((p.boostSpeed || 26) * S * 1.2)}`);
    }

    platformLines.push(
      `\t{ kind = "${p.kind}", pos = Vector3.new(${px}, ${py}, ${pz}), size = Vector3.new(${sx}, ${sy}, ${sz}), color = Color3.fromRGB(${r}, ${g}, ${b})${extras.length ? ', ' + extras.join(', ') : ''} },`,
    );
  }

  const sweeperLines = course.sweepers.map(
    (sw) =>
      `\t{ pos = Vector3.new(${fmt(sw.center.x * S)}, ${fmt(sw.height * S + yOffset)}, ${fmt(sw.center.z * S)}), radius = ${fmt(sw.radius * S)}, speed = ${fmt(sw.speed)} },`,
  );

  const coinLines = course.coins.map(
    (c) => `\tVector3.new(${fmt(c.basePos.x * S)}, ${fmt(c.basePos.y * S + yOffset)}, ${fmt(c.basePos.z * S)}),`,
  );

  const buildingLines = options.includeBuildings
    ? course.buildingParts.map((b) => {
        const [r, g, bl] = hexToRgb(b.colorHex);
        const flags: string[] = [];
        if (b.yaw !== 0) flags.push(`yaw = ${fmt(b.yaw)}`);
        if (b.neon) flags.push('neon = true');
        if (b.glass) flags.push('glass = true');
        return `\t{ pos = Vector3.new(${fmt(b.x * S)}, ${fmt(b.y * S + yOffset)}, ${fmt(b.z * S)}), size = Vector3.new(${fmt(b.w * S)}, ${fmt(b.h * S)}, ${fmt(b.d * S)}), color = Color3.fromRGB(${r}, ${g}, ${bl})${flags.length ? ', ' + flags.join(', ') : ''} },`;
      })
    : [];

  const archLines = options.includeBuildings
    ? course.archData.map((a) => {
        const [r, g, bl] = hexToRgb(a.colorHex);
        return `\t{ pos = Vector3.new(${fmt(a.x * S)}, ${fmt(a.y * S + yOffset)}, ${fmt(a.z * S)}), yaw = ${fmt(a.yaw)}, span = ${fmt(a.span * S)}, color = Color3.fromRGB(${r}, ${g}, ${bl}) },`;
      })
    : [];

  const treeLines = options.includeBuildings
    ? course.treeData.map(
        (t) =>
          `\t{ pos = Vector3.new(${fmt(t.x * S)}, ${fmt(t.y * S + yOffset)}, ${fmt(t.z * S)}), scale = ${fmt(t.scale * S)} },`,
      )
    : [];

  const islandLines = options.includeBuildings
    ? course.islandData.map(
        (isl) =>
          `\t{ pos = Vector3.new(${fmt(isl.x * S)}, ${fmt(isl.y * S + yOffset)}, ${fmt(isl.z * S)}), scale = ${fmt(isl.scale * S)} },`,
      )
    : [];

  const bannerLines = options.includeBuildings
    ? course.bannerData.map((bn) => {
        const [r, g, bl] = hexToRgb(bn.colorHex);
        return `\t{ pos = Vector3.new(${fmt(bn.x * S)}, ${fmt(bn.y * S + yOffset)}, ${fmt(bn.z * S)}), yaw = ${fmt(bn.yaw)}, side = ${bn.sideSign}, color = Color3.fromRGB(${r}, ${g}, ${bl}) },`;
      })
    : [];

  const cloudLines = options.includeBuildings
    ? course.cloudData.map(
        (cl) =>
          `\t{ pos = Vector3.new(${fmt(cl.x * S)}, ${fmt(cl.y * S + yOffset)}, ${fmt(cl.z * S)}), puffs = ${cl.puffs}, speed = ${fmt(cl.driftSpeed * S)} },`,
      )
    : [];

  const spawnX = fmt(course.spawnPos.x * S);
  const spawnY = fmt(course.spawnPos.y * S + yOffset + 2);
  const spawnZ = fmt(course.spawnPos.z * S);

  const crownX = fmt(course.finishPos.x * S);
  const crownY = fmt(course.crownBaseY * S + yOffset);
  const crownZ = fmt(course.finishPos.z * S);

  const worldCx = fmt(((course.minimapBounds.minX + course.minimapBounds.maxX) / 2) * S);
  const worldCz = fmt(((course.minimapBounds.minZ + course.minimapBounds.maxZ) / 2) * S);
  const cloudWrapMin = fmt((course.minimapBounds.minX - 100) * S);
  const cloudWrapMax = fmt((course.minimapBounds.maxX + 100) * S);

  const stageNamesLua = STAGES.map((s) => `\t[${s.index}] = "${s.name}",`).join('\n');

  return `--[[
  =====================================================================
  MEGA OBBY — MEGA-EDITION (${STAGES.length} STUFEN + GEBÄUDE + SOFORT-RESPAWN!)
  =====================================================================
  ENTHÄLT:
  - Alle ${STAGES.length} riesigen kurvigen Parkour-Stufen (${course.platforms.length} Blöcke)
  - Sofort-Respawn zum letzten Checkpoint bei Lava, roten Kill-Platten, Walzen & Absturz
  - ${options.includeBuildings ? `Alle Gebäude, Festung, Türme, Pavillon, Laternen & Tempel (${course.buildingParts.length} Teile)` : 'Gebäude deaktiviert'}
  - ${options.includeBuildings ? `${course.archData.length} Himmelsbögen, ${course.islandData.length} Inseln, ${course.treeData.length} Bäume, ${course.bannerData.length} Fahnen & ${course.cloudData.length} Wolken` : 'Deko deaktiviert'}
  - ${course.sweepers.length} drehende Walzen & ${course.coins.length} goldene Münzen
  - Mehrteilige rotierende Sieges-Krone & Feuerwerk an der Olymp-Zitadelle

  SO FÜGST DU ES EIN:
  1. Öffne Roblox Studio -> erstelle eine leere "Baseplate"-Welt
  2. Lösche optional die graue Baseplate im Workspace (damit das Meer sichtbar ist!)
  3. Suche rechts im Explorer "ServerScriptService"
  4. Klicke "+" -> füge ein neues "Script" ein
  5. Lösche den Inhalt, füge diesen gesamten Code ein und drücke "Play"!
  6. Für Copyright-freie Musik: Tab "Musik-Script" kopieren -> StarterPlayerScripts -> LocalScript!
]]

local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local Lighting = game:GetService("Lighting")
local Debris = game:GetService("Debris")

workspace.Gravity = 136

local existing = workspace:FindFirstChild("MegaObbyWorld")
if existing then existing:Destroy() end

local worldFolder = Instance.new("Folder")
worldFolder.Name = "MegaObbyWorld"
worldFolder.Parent = workspace

local buildingsFolder = Instance.new("Folder")
buildingsFolder.Name = "BuildingsAndDecor"
buildingsFolder.Parent = worldFolder

local coinsFolder = Instance.new("Folder")
coinsFolder.Name = "Coins"
coinsFolder.Parent = worldFolder

local movingParts = {}
local sweeperPivots = {}
local floatingCrystals = {}
local driftingClouds = {}
local checkpointSpawns = {}
local checkpointY = {}
local respawnDebounce = {}

local STAGE_NAMES = {
${stageNamesLua}
}

${
  options.includeAtmosphere
    ? `-- === SONNIGE HIMMELS-ATMOSPHÄRE & RIESIGES MEER (4 Kacheln) ===
Lighting.ClockTime = 14.2
Lighting.Brightness = 2.4
Lighting.OutdoorAmbient = Color3.fromRGB(160, 195, 225)
Lighting.FogColor = Color3.fromRGB(205, 232, 255)
Lighting.FogStart = 420
Lighting.FogEnd = 2200

for _, ox in ipairs({-1024, 1024}) do
\tfor _, oz in ipairs({-1024, 1024}) do
\t\tlocal ocean = Instance.new("Part")
\t\tocean.Name = "Ocean"
\t\tocean.Anchored = true
\t\tocean.CanCollide = false
\t\tocean.Size = Vector3.new(2048, 4, 2048)
\t\tocean.Position = Vector3.new(${worldCx} + ox, ${fmt(-28 * S + yOffset)}, ${worldCz} + oz)
\t\tocean.Color = Color3.fromRGB(14, 165, 233)
\t\tocean.Material = Enum.Material.SmoothPlastic
\t\tocean.Transparency = 0.12
\t\tocean.Parent = worldFolder
\tend
end`
    : '-- Atmosphäre deaktiviert'
}

local function playSound(parent, soundId, volume, pitch)
${
  options.includeSounds
    ? `\tlocal s = Instance.new("Sound")
\ts.SoundId = soundId
\ts.Volume = volume or 0.6
\ts.PlaybackSpeed = pitch or 1
\ts.Parent = parent
\ts:Play()
\tDebris:AddItem(s, 3)`
    : '\t-- Sounds deaktiviert'
}
end

-- === SOFORT-RESPAWN ZUM LETZTEN CHECKPOINT (kein nerviger Tod!) ===
local function teleportToCheckpoint(player)
\tif not player or respawnDebounce[player] then return end
\trespawnDebounce[player] = true
\tlocal char = player.Character
\tlocal hrp = char and char:FindFirstChild("HumanoidRootPart")
\tlocal ls = player:FindFirstChild("leaderstats")
\tlocal st = ls and ls:FindFirstChild("Stage")
\tlocal stageNum = (st and st.Value) or 1
\tlocal target = checkpointSpawns[stageNum] or checkpointSpawns[1]
\tif hrp and target then
\t\thrp.AssemblyLinearVelocity = Vector3.zero
\t\thrp.AssemblyAngularVelocity = Vector3.zero
\t\thrp.CFrame = target
\t\tplaySound(hrp, "rbxassetid://131961136", 0.45, 0.72)
\tend
\ttask.delay(0.35, function()
\t\trespawnDebounce[player] = nil
\tend)
end

-- === START-SPAWN ===
local spawnLocation = Instance.new("SpawnLocation")
spawnLocation.Name = "ObbyStartSpawn"
spawnLocation.Anchored = true
spawnLocation.CanCollide = true
spawnLocation.Size = Vector3.new(10, 1, 10)
spawnLocation.CFrame = CFrame.new(${spawnX}, ${spawnY}, ${spawnZ})
spawnLocation.Color = Color3.fromRGB(16, 185, 129)
spawnLocation.TopSurface = Enum.SurfaceType.Studs
spawnLocation.Transparency = 0.25
spawnLocation.Parent = worldFolder
checkpointSpawns[1] = CFrame.new(${spawnX}, ${fmt(Number(spawnY) + 4)}, ${spawnZ})
checkpointY[1] = ${spawnY}

${
  options.includeLeaderstats
    ? `-- === LEADERSTATS (Stage & Münzen) ===
local function setupPlayer(player)
\tlocal ls = Instance.new("Folder")
\tls.Name = "leaderstats"
\tls.Parent = player

\tlocal stage = Instance.new("IntValue")
\tstage.Name = "Stage"
\tstage.Value = 1
\tstage.Parent = ls

\tlocal coins = Instance.new("IntValue")
\tcoins.Name = "Coins"
\tcoins.Value = 0
\tcoins.Parent = ls

\tplayer.CharacterAdded:Connect(function(char)
\t\tlocal hrp = char:WaitForChild("HumanoidRootPart", 5)
\t\tlocal hum = char:WaitForChild("Humanoid", 5)
\t\tif hum then
\t\t\thum.WalkSpeed = 25
\t\t\thum.UseJumpPower = true
\t\t\thum.JumpPower = 60
\t\tend
\t\tlocal target = checkpointSpawns[stage.Value]
\t\tif hrp and target then
\t\t\ttask.wait(0.05)
\t\t\thrp.CFrame = target
\t\tend
\tend)
end

Players.PlayerAdded:Connect(setupPlayer)
for _, p in ipairs(Players:GetPlayers()) do
\ttask.spawn(setupPlayer, p)
end`
    : '-- Leaderstats deaktiviert'
}

local function spawnFirework(pos)
\tlocal anchor = Instance.new("Part")
\tanchor.Anchored = true
\tanchor.CanCollide = false
\tanchor.Transparency = 1
\tanchor.Position = pos
\tanchor.Parent = worldFolder

\tlocal pe = Instance.new("ParticleEmitter")
\tpe.Texture = "rbxassetid://243098098"
\tpe.Color = ColorSequence.new({
\t\tColorSequenceKeypoint.new(0, Color3.fromRGB(250, 204, 21)),
\t\tColorSequenceKeypoint.new(0.5, Color3.fromRGB(56, 189, 248)),
\t\tColorSequenceKeypoint.new(1, Color3.fromRGB(244, 63, 94)),
\t})
\tpe.Speed = NumberRange.new(18, 36)
\tpe.Lifetime = NumberRange.new(0.8, 1.4)
\tpe.SpreadAngle = Vector2.new(180, 180)
\tpe.Rate = 0
\tpe.Parent = anchor
\tpe:Emit(50)
\tDebris:AddItem(anchor, 2.5)
end

-- === HELPER: MEHRTEILIGER BAUM, BOGEN, FAHNE, INSEL, WOLKE ===
local function buildTree(pos, sc)
\tlocal m = Instance.new("Model")
\tm.Name = "Tree"
\tlocal trunk = Instance.new("Part")
\ttrunk.Anchored = true
\ttrunk.Size = Vector3.new(0.8 * sc, 2.4 * sc, 0.8 * sc)
\ttrunk.Position = pos + Vector3.new(0, 1.2 * sc, 0)
\ttrunk.Color = Color3.fromRGB(120, 53, 15)
\ttrunk.Material = Enum.Material.Wood
\ttrunk.Parent = m

\tlocal layers = {
\t\t{ y = 2.8, w = 2.8, h = 1.3, c = Color3.fromRGB(22, 163, 74) },
\t\t{ y = 3.9, w = 2.1, h = 1.2, c = Color3.fromRGB(34, 197, 94) },
\t\t{ y = 4.8, w = 1.2, h = 0.9, c = Color3.fromRGB(34, 197, 94) },
\t}
\tfor _, l in ipairs(layers) do
\t\tlocal leaf = Instance.new("Part")
\t\tleaf.Anchored = true
\t\tleaf.Size = Vector3.new(l.w * sc, l.h * sc, l.w * sc)
\t\tleaf.Position = pos + Vector3.new(0, l.y * sc, 0)
\t\tleaf.Color = l.c
\t\tleaf.TopSurface = Enum.SurfaceType.Studs
\t\tleaf.Material = Enum.Material.Grass
\t\tleaf.Parent = m
\tend
\tm.Parent = buildingsFolder
end

local function buildArch(cfg)
\tlocal baseCF = CFrame.new(cfg.pos) * CFrame.Angles(0, cfg.yaw, 0)
\tlocal m = Instance.new("Model")
\tm.Name = "SkyArch"
\tlocal s = ${fmt(S)}
\tfor _, side in ipairs({-1, 1}) do
\t\tlocal p = Instance.new("Part")
\t\tp.Anchored = true
\t\tp.Size = Vector3.new(0.75 * s, 6.2 * s, 0.75 * s)
\t\tp.CFrame = baseCF * CFrame.new(side * (cfg.span / 2), 3.1 * s, 0)
\t\tp.Color = Color3.fromRGB(248, 250, 252)
\t\tp.Parent = m

\t\tlocal cap = Instance.new("Part")
\t\tcap.Anchored = true
\t\tcap.Size = Vector3.new(0.95 * s, 0.65 * s, 0.95 * s)
\t\tcap.CFrame = baseCF * CFrame.new(side * (cfg.span / 2), 5.6 * s, 0)
\t\tcap.Color = cfg.color
\t\tcap.Material = Enum.Material.Neon
\t\tcap.Parent = m
\tend
\tlocal top = Instance.new("Part")
\ttop.Anchored = true
\ttop.Size = Vector3.new(cfg.span + 1.2 * s, 0.75 * s, 1.0 * s)
\ttop.CFrame = baseCF * CFrame.new(0, 6.35 * s, 0)
\ttop.Color = cfg.color
\ttop.Material = Enum.Material.Neon
\ttop.Parent = m
\tm.Parent = buildingsFolder
end

local function buildBanner(cfg)
\tlocal s = ${fmt(S)}
\tlocal baseCF = CFrame.new(cfg.pos) * CFrame.Angles(0, cfg.yaw, 0)
\tlocal m = Instance.new("Model")
\tm.Name = "VictoryBanner"

\tlocal pole = Instance.new("Part")
\tpole.Anchored = true
\tpole.Shape = Enum.PartType.Cylinder
\tpole.Size = Vector3.new(12.2 * s, 0.35 * s, 0.35 * s)
\tpole.CFrame = baseCF * CFrame.new(0, 6.1 * s, 0) * CFrame.Angles(0, 0, math.pi / 2)
\tpole.Color = Color3.fromRGB(248, 250, 252)
\tpole.Material = Enum.Material.Metal
\tpole.Parent = m

\tlocal ball = Instance.new("Part")
\tball.Anchored = true
\tball.Shape = Enum.PartType.Ball
\tball.Size = Vector3.new(0.9 * s, 0.9 * s, 0.9 * s)
\tball.CFrame = baseCF * CFrame.new(0, 12.35 * s, 0)
\tball.Color = Color3.fromRGB(250, 204, 21)
\tball.Material = Enum.Material.Neon
\tball.Parent = m

\tlocal flag = Instance.new("Part")
\tflag.Anchored = true
\tflag.Size = Vector3.new(4.0 * s, 2.1 * s, 0.2 * s)
\tflag.CFrame = baseCF * CFrame.new(cfg.side * 2.0 * s, 10.9 * s, 0)
\tflag.Color = cfg.color
\tflag.Material = Enum.Material.Fabric
\tflag.Parent = m
\tm.Parent = buildingsFolder
end

-- === KURS-DATEN ===
local PLATFORMS = {
${platformLines.join('\n')}
}

local SWEEPERS = {
${sweeperLines.join('\n')}
}

local COINS = {
${coinLines.join('\n')}
}

${
  options.includeBuildings
    ? `local BUILDING_PARTS = {
${buildingLines.join('\n')}
}

local ARCHES = {
${archLines.join('\n')}
}

local TREES = {
${treeLines.join('\n')}
}

local ISLANDS = {
${islandLines.join('\n')}
}

local BANNERS = {
${bannerLines.join('\n')}
}

local CLOUDS = {
${cloudLines.join('\n')}
}

-- === ALLE GEBÄUDE, TÜRME, PAVILLON, LATERNEN & TEMPEL BAUEN ===
for _, b in ipairs(BUILDING_PARTS) do
\tlocal p = Instance.new("Part")
\tp.Name = "BuildingPart"
\tp.Anchored = true
\tp.Size = b.size
\tp.CFrame = CFrame.new(b.pos) * CFrame.Angles(0, b.yaw or 0, 0)
\tp.Color = b.color
\tp.TopSurface = Enum.SurfaceType.Studs
\tif b.glass then
\t\tp.Material = Enum.Material.Glass
\t\tp.Transparency = 0.45
\telseif b.neon then
\t\tp.Material = Enum.Material.Neon
\telse
\t\tp.Material = Enum.Material.SmoothPlastic
\tend
\tp.Parent = buildingsFolder
end

for _, a in ipairs(ARCHES) do buildArch(a) end
for _, bn in ipairs(BANNERS) do buildBanner(bn) end
for _, t in ipairs(TREES) do buildTree(t.pos, t.scale) end

-- === SCHWEBENDE DEKO-INSELN ===
for _, isl in ipairs(ISLANDS) do
\tlocal sc = isl.scale
\tlocal top = Instance.new("Part")
\ttop.Name = "FloatingIslandTop"
\ttop.Anchored = true
\ttop.Size = Vector3.new(14 * sc, 2.2 * sc, 14 * sc)
\ttop.Position = isl.pos
\ttop.Color = Color3.fromRGB(74, 222, 128)
\ttop.TopSurface = Enum.SurfaceType.Studs
\ttop.Material = Enum.Material.Grass
\ttop.Parent = buildingsFolder

\tlocal rock1 = Instance.new("Part")
\trock1.Anchored = true
\trock1.Size = Vector3.new(10.5 * sc, 4.2 * sc, 10.5 * sc)
\trock1.Position = isl.pos - Vector3.new(0, 3.2 * sc, 0)
\trock1.Color = Color3.fromRGB(146, 64, 14)
\trock1.Material = Enum.Material.Slate
\trock1.Parent = buildingsFolder

\tlocal rock2 = Instance.new("Part")
\trock2.Anchored = true
\trock2.Size = Vector3.new(6.2 * sc, 4.8 * sc, 6.2 * sc)
\trock2.Position = isl.pos - Vector3.new(0, 7.6 * sc, 0)
\trock2.Color = Color3.fromRGB(120, 53, 15)
\trock2.Material = Enum.Material.Slate
\trock2.Parent = buildingsFolder
end

-- === ZIEHENDE WOLKEN ===
for _, cl in ipairs(CLOUDS) do
\tlocal model = Instance.new("Model")
\tmodel.Name = "Cloud"
\tlocal baseParts = {}
\tfor p = 1, cl.puffs do
\t\tlocal puff = Instance.new("Part")
\t\tpuff.Anchored = true
\t\tpuff.CanCollide = false
\t\tpuff.Size = Vector3.new((9 + (p % 2) * 5) * ${fmt(S)}, 3.4 * ${fmt(S)}, 8 * ${fmt(S)})
\t\tlocal off = Vector3.new((p - 1.2) * 5.2 * ${fmt(S)}, (p % 2) * 1.5 * ${fmt(S)}, 0)
\t\tpuff.Position = cl.pos + off
\t\tpuff.Color = Color3.fromRGB(255, 255, 255)
\t\tpuff.Material = Enum.Material.SmoothPlastic
\t\tpuff.Parent = model
\t\ttable.insert(baseParts, { part = puff, off = off })
\tend
\tmodel.Parent = buildingsFolder
\ttable.insert(driftingClouds, { parts = baseParts, pos = cl.pos, speed = cl.speed })
end`
    : '-- Gebäude & Deko deaktiviert'
}

-- === ALLE PLATTFORMEN, KURVEN, CHECKPOINT-TORE & NEON-LEITPLANKEN ===
local victoryCooldown = {}
local sScale = ${fmt(S)}

for i, cfg in ipairs(PLATFORMS) do
\tlocal yaw = cfg.yaw or 0
\tlocal baseCF = CFrame.new(cfg.pos) * CFrame.Angles(0, yaw, 0)

\tlocal part = Instance.new("Part")
\tpart.Name = cfg.kind .. "_" .. i
\tpart.Anchored = true
\tpart.Size = cfg.size
\tpart.CFrame = baseCF
\tpart.Color = cfg.color
\tpart.TopSurface = Enum.SurfaceType.Studs
\tpart.BottomSurface = Enum.SurfaceType.Smooth

\tif cfg.kind == "ice" then
\t\tpart.Material = Enum.Material.Ice
\t\tpart.Transparency = 0.1
\t\tpart.CustomPhysicalProperties = PhysicalProperties.new(0.7, 0.05, 0.0, 1.0, 0.0)
\telseif cfg.kind == "lava" or cfg.kind == "kill" or cfg.kind == "bounce" or cfg.kind == "boost" then
\t\tpart.Material = Enum.Material.Neon
\telse
\t\tpart.Material = Enum.Material.Plastic
\tend
\tpart.Parent = worldFolder

\t-- Gelbes Warn-Kreuz auf verbotenen roten Kill-Platten
\tif cfg.kind == "kill" then
\t\tlocal barLen = math.min(cfg.size.X, cfg.size.Z) * 0.78
\t\tfor _, rot in ipairs({math.pi / 4, -math.pi / 4}) do
\t\t\tlocal xBar = Instance.new("Part")
\t\t\txBar.Anchored = true
\t\t\txBar.CanCollide = false
\t\t\txBar.Size = Vector3.new(barLen, 0.22, 0.55)
\t\t\txBar.CFrame = baseCF * CFrame.new(0, cfg.size.Y / 2 + 0.12, 0) * CFrame.Angles(0, rot, 0)
\t\t\txBar.Color = Color3.fromRGB(250, 204, 21)
\t\t\txBar.Material = Enum.Material.Neon
\t\t\txBar.Parent = worldFolder
\t\tend
\tend

\t-- Unterseite / Sockel-Rahmen für sauberes Aussehen
\tif cfg.kind ~= "lava" and cfg.kind ~= "kill" and cfg.kind ~= "checkpoint" and cfg.size.Y >= 2 then
\t\tlocal trim = Instance.new("Part")
\t\ttrim.Anchored = true
\t\ttrim.CanCollide = false
\t\ttrim.Size = Vector3.new(cfg.size.X * 0.9, cfg.size.Y * 0.35, cfg.size.Z * 0.9)
\t\ttrim.CFrame = baseCF * CFrame.new(0, -cfg.size.Y * 0.56, 0)
\t\ttrim.Color = cfg.color:Lerp(Color3.new(0, 0, 0), 0.32)
\t\ttrim.Material = Enum.Material.SmoothPlastic
\t\ttrim.Parent = worldFolder
\tend

\tif cfg.curb then
\t\tfor _, side in ipairs({-1, 1}) do
\t\t\tlocal curb = Instance.new("Part")
\t\t\tcurb.Anchored = true
\t\t\tcurb.Size = Vector3.new(0.55, 0.7, cfg.size.Z)
\t\t\tcurb.CFrame = baseCF * CFrame.new(side * (cfg.size.X / 2 - 0.28), cfg.size.Y / 2 + 0.35, 0)
\t\t\tcurb.Material = Enum.Material.Neon
\t\t\tcurb.Color = cfg.curb
\t\t\tcurb.Parent = worldFolder
\t\tend
\tend

\tif cfg.kind == "lava" or cfg.kind == "kill" then
\t\tpart.Touched:Connect(function(hit)
\t\t\tlocal player = Players:GetPlayerFromCharacter(hit.Parent)
\t\t\tif player then
\t\t\t\tteleportToCheckpoint(player)
\t\t\tend
\t\tend)

\telseif cfg.kind == "bounce" then
\t\tlocal debounce = {}
\t\tpart.Touched:Connect(function(hit)
\t\t\tlocal char = hit.Parent
\t\t\tlocal hrp = char and char:FindFirstChild("HumanoidRootPart")
\t\t\tif hrp and not debounce[char] then
\t\t\t\tdebounce[char] = true
\t\t\t\tlocal v = hrp.AssemblyLinearVelocity
\t\t\t\thrp.AssemblyLinearVelocity = Vector3.new(v.X, cfg.bounce or 50, v.Z)
\t\t\t\tplaySound(part, "rbxassetid://131961136", 0.5, 1.35)
\t\t\t\ttask.delay(0.35, function() debounce[char] = nil end)
\t\t\tend
\t\tend)

\telseif cfg.kind == "boost" then
\t\tpart.Touched:Connect(function(hit)
\t\t\tlocal hrp = hit.Parent and hit.Parent:FindFirstChild("HumanoidRootPart")
\t\t\tif hrp then
\t\t\t\tlocal lv = part.CFrame.LookVector
\t\t\t\tlocal spd = cfg.boost or 62
\t\t\t\thrp.AssemblyLinearVelocity = Vector3.new(lv.X * spd, hrp.AssemblyLinearVelocity.Y, lv.Z * spd)
\t\t\tend
\t\tend)

\telseif cfg.kind == "crumble" then
\t\tlocal active = true
\t\tpart.Touched:Connect(function(hit)
\t\t\tlocal hum = hit.Parent and hit.Parent:FindFirstChildOfClass("Humanoid")
\t\t\tif hum and active then
\t\t\t\tactive = false
\t\t\t\tfor step = 1, 6 do
\t\t\t\t\tpart.Transparency = step * 0.1
\t\t\t\t\tpart.CFrame = baseCF * CFrame.new(math.random(-2, 2) * 0.15, 0, math.random(-2, 2) * 0.15)
\t\t\t\t\ttask.wait(0.12)
\t\t\t\tend
\t\t\t\tpart.CanCollide = false
\t\t\t\tpart.Transparency = 1
\t\t\t\ttask.wait(2.7)
\t\t\t\tpart.CFrame = baseCF
\t\t\t\tpart.Transparency = 0
\t\t\t\tpart.CanCollide = true
\t\t\t\tactive = true
\t\t\tend
\t\tend)

\telseif cfg.kind == "moving" then
\t\ttable.insert(movingParts, {
\t\t\tpart = part,
\t\t\tbasePos = cfg.pos,
\t\t\tyaw = yaw,
\t\t\taxis = cfg.axis,
\t\t\tamp = cfg.amp,
\t\t\tspeed = cfg.speed,
\t\t\tphase = cfg.phase or 0,
\t\t})

\telseif cfg.kind == "checkpoint" then
\t\tpart.Material = Enum.Material.Neon
\t\tlocal stageNum = cfg.stage
\t\tcheckpointSpawns[stageNum] = CFrame.new(cfg.pos + Vector3.new(0, 4.5, 0)) * CFrame.Angles(0, yaw, 0)
\t\tcheckpointY[stageNum] = cfg.pos.Y

\t\t-- Mehrteiliges Checkpoint-Tor (Sockel, 2 Säulen, Streifen, Querbalken, Kristall)
\t\tlocal gate = Instance.new("Model")
\t\tgate.Name = "CheckpointGate_" .. stageNum
\t\tlocal stripes = {}
\t\tfor _, side in ipairs({-1, 1}) do
\t\t\tlocal px = side * 3.6 * sScale
\t\t\tlocal plinth = Instance.new("Part")
\t\t\tplinth.Anchored = true
\t\t\tplinth.Size = Vector3.new(1.1 * sScale, 0.7 * sScale, 1.1 * sScale)
\t\t\tplinth.CFrame = baseCF * CFrame.new(px, 0.35 * sScale, 0)
\t\t\tplinth.Color = Color3.fromRGB(248, 250, 252)
\t\t\tplinth.Parent = gate

\t\t\tlocal post = Instance.new("Part")
\t\t\tpost.Anchored = true
\t\t\tpost.Size = Vector3.new(0.65 * sScale, 4.1 * sScale, 0.65 * sScale)
\t\t\tpost.CFrame = baseCF * CFrame.new(px, 2.4 * sScale, 0)
\t\t\tpost.Color = Color3.fromRGB(248, 250, 252)
\t\t\tpost.Parent = gate

\t\t\tlocal stripe = Instance.new("Part")
\t\t\tstripe.Anchored = true
\t\t\tstripe.Size = Vector3.new(0.8 * sScale, 0.58 * sScale, 0.8 * sScale)
\t\t\tstripe.CFrame = baseCF * CFrame.new(px, 3.85 * sScale, 0)
\t\t\tstripe.Color = cfg.color
\t\t\tstripe.Material = Enum.Material.Neon
\t\t\tstripe.Parent = gate
\t\t\ttable.insert(stripes, stripe)
\t\tend

\t\tlocal bar = Instance.new("Part")
\t\tbar.Anchored = true
\t\tbar.Size = Vector3.new(8.2 * sScale, 0.58 * sScale, 0.78 * sScale)
\t\tbar.CFrame = baseCF * CFrame.new(0, 4.55 * sScale, 0)
\t\tbar.Color = Color3.fromRGB(248, 250, 252)
\t\tbar.Parent = gate

\t\tlocal crystal = Instance.new("Part")
\t\tcrystal.Size = Vector3.new(1.0 * sScale, 1.0 * sScale, 1.0 * sScale)
\t\tcrystal.Anchored = true
\t\tcrystal.CanCollide = false
\t\tcrystal.Material = Enum.Material.Neon
\t\tcrystal.Color = cfg.color
\t\tlocal cPos = cfg.pos + Vector3.new(0, 5.75 * sScale, 0)
\t\tcrystal.CFrame = CFrame.new(cPos) * CFrame.Angles(math.pi / 4, 0, math.pi / 4)
\t\tcrystal.Parent = gate
\t\tgate.Parent = buildingsFolder
\t\ttable.insert(floatingCrystals, { part = crystal, basePos = cPos, phase = stageNum })

\t\tlocal bb = Instance.new("BillboardGui")
\t\tbb.Size = UDim2.new(0, 210, 0, 44)
\t\tbb.StudsOffset = Vector3.new(0, 2.8, 0)
\t\tbb.Parent = crystal
\t\tlocal lbl = Instance.new("TextLabel")
\t\tlbl.Size = UDim2.fromScale(1, 1)
\t\tlbl.BackgroundTransparency = 1
\t\tlbl.Text = stageNum .. ". " .. (STAGE_NAMES[stageNum] or "Checkpoint")
\t\tlbl.TextColor3 = Color3.new(1, 1, 1)
\t\tlbl.TextStrokeTransparency = 0.2
\t\tlbl.Font = Enum.Font.GothamBold
\t\tlbl.TextScaled = true
\t\tlbl.Parent = bb

\t\tpart.Touched:Connect(function(hit)
\t\t\tlocal player = Players:GetPlayerFromCharacter(hit.Parent)
\t\t\tif player then
\t\t\t\tlocal ls = player:FindFirstChild("leaderstats")
\t\t\t\tlocal st = ls and ls:FindFirstChild("Stage")
\t\t\t\tif st and stageNum > st.Value then
\t\t\t\t\tst.Value = stageNum
\t\t\t\t\tpart.Color = Color3.fromRGB(16, 185, 129)
\t\t\t\t\tcrystal.Color = Color3.fromRGB(16, 185, 129)
\t\t\t\t\tfor _, sp in ipairs(stripes) do sp.Color = Color3.fromRGB(16, 185, 129) end
\t\t\t\t\tplaySound(part, "rbxassetid://4612375233", 0.65, 1.0)
\t\t\t\tend
\t\t\tend
\t\tend)

\telseif cfg.kind == "finish" then
\t\tpart.Touched:Connect(function(hit)
\t\t\tlocal player = Players:GetPlayerFromCharacter(hit.Parent)
\t\t\tif player and not victoryCooldown[player] then
\t\t\t\tvictoryCooldown[player] = true
\t\t\t\tplaySound(part, "rbxassetid://1837849285", 0.75, 1.0)
\t\t\t\tfor f = 1, 8 do
\t\t\t\t\tspawnFirework(cfg.pos + Vector3.new(math.random(-16, 16), math.random(12, 26), math.random(-16, 16)))
\t\t\t\t\ttask.wait(0.32)
\t\t\t\tend
\t\t\t\ttask.delay(4, function() victoryCooldown[player] = nil end)
\t\t\tend
\t\tend)
\tend
end

-- === MEHRTEILIGE GOLDENE SIEGES-KRONE AM OLYMP-GIPFEL ===
local crownModel = Instance.new("Model")
crownModel.Name = "VictoryCrown"
local crownCenter = Vector3.new(${crownX}, ${crownY}, ${crownZ})
local crownParts = {}
local function addCrownPart(shape, size, offset, color, isNeon)
\tlocal p = Instance.new("Part")
\tp.Shape = shape
\tp.Anchored = true
\tp.CanCollide = false
\tp.Size = size
\tp.Color = color
\tp.Material = isNeon and Enum.Material.Neon or Enum.Material.Metal
\tp.Parent = crownModel
\ttable.insert(crownParts, { part = p, off = offset })
end
addCrownPart(Enum.PartType.Cylinder, Vector3.new(1.8 * sScale, 3.6 * sScale, 3.6 * sScale), Vector3.new(0, 0, 0), Color3.fromRGB(250, 204, 21), true)
for k = 0, 5 do
\tlocal ang = (k / 6) * math.pi * 2
\tlocal sx = math.cos(ang) * 1.42 * sScale
\tlocal sz = math.sin(ang) * 1.42 * sScale
\taddCrownPart(Enum.PartType.Block, Vector3.new(0.8 * sScale, 1.4 * sScale, 0.8 * sScale), Vector3.new(sx, 1.0 * sScale, sz), Color3.fromRGB(250, 204, 21), true)
\tlocal gemCol = (k % 2 == 0) and Color3.fromRGB(56, 189, 248) or Color3.fromRGB(244, 63, 94)
\taddCrownPart(Enum.PartType.Ball, Vector3.new(0.75 * sScale, 0.75 * sScale, 0.75 * sScale), Vector3.new(sx * 1.2, 0.05, sz * 1.2), gemCol, true)
end
crownModel.Parent = worldFolder

-- === DREHENDE WALZEN (SWEEPERS) ===
for i, sw in ipairs(SWEEPERS) do
\tlocal hub = Instance.new("Part")
\thub.Name = "SweeperHub_" .. i
\thub.Shape = Enum.PartType.Cylinder
\thub.Anchored = true
\thub.Color = Color3.fromRGB(30, 41, 59)
\thub.Size = Vector3.new(4, 3.6, 3.6)
\thub.CFrame = CFrame.new(sw.pos) * CFrame.Angles(0, 0, math.pi / 2)
\thub.Parent = worldFolder

\tlocal bar = Instance.new("Part")
\tbar.Name = "SweeperBar_" .. i
\tbar.Anchored = true
\tbar.Material = Enum.Material.Neon
\tbar.Color = Color3.fromRGB(239, 68, 68)
\tbar.Size = Vector3.new(sw.radius * 2, 1.8, 1.8)
\tbar.CFrame = CFrame.new(sw.pos)
\tbar.Parent = worldFolder

\tbar.Touched:Connect(function(hit)
\t\tlocal player = Players:GetPlayerFromCharacter(hit.Parent)
\t\tif player then
\t\t\tteleportToCheckpoint(player)
\t\tend
\tend)

\ttable.insert(sweeperPivots, { bar = bar, center = sw.pos, speed = sw.speed, angle = 0 })
end

-- === SAMMELBARE MÜNZEN ===
for i, pos in ipairs(COINS) do
\tlocal coin = Instance.new("Part")
\tcoin.Name = "Coin_" .. i
\tcoin.Shape = Enum.PartType.Cylinder
\tcoin.Anchored = true
\tcoin.CanCollide = false
\tcoin.Material = Enum.Material.Neon
\tcoin.Color = Color3.fromRGB(250, 204, 21)
\tcoin.Size = Vector3.new(0.55, 2.3, 2.3)
\tcoin.CFrame = CFrame.new(pos) * CFrame.Angles(0, 0, math.pi / 2)
\tcoin.Parent = coinsFolder

\tlocal taken = false
\tcoin.Touched:Connect(function(hit)
\t\tif taken then return end
\t\tlocal player = Players:GetPlayerFromCharacter(hit.Parent)
\t\tif player then
\t\t\ttaken = true
\t\t\tlocal ls = player:FindFirstChild("leaderstats")
\t\t\tlocal cv = ls and ls:FindFirstChild("Coins")
\t\t\tif cv then cv.Value += 1 end
\t\t\tplaySound(coin, "rbxassetid://131323304", 0.5, 1.15)
\t\t\tcoin.Transparency = 1
\t\t\ttask.wait(15)
\t\t\tcoin.Transparency = 0
\t\t\ttaken = false
\t\tend
\tend)
end

-- === DYNAMISCHER FALL-SCHUTZ (Sofort-Respawn zum letzten Checkpoint!) ===
task.spawn(function()
\twhile task.wait(0.2) do
\t\tfor _, player in ipairs(Players:GetPlayers()) do
\t\t\tlocal char = player.Character
\t\t\tlocal hrp = char and char:FindFirstChild("HumanoidRootPart")
\t\t\tif hrp then
\t\t\t\tlocal ls = player:FindFirstChild("leaderstats")
\t\t\t\tlocal st = ls and ls:FindFirstChild("Stage")
\t\t\t\tlocal stageNum = (st and st.Value) or 1
\t\t\t\tlocal baseY = checkpointY[stageNum] or ${fmt(yOffset)}
\t\t\t\tif hrp.Position.Y < baseY - ${fmt(18 * S)} then
\t\t\t\t\tteleportToCheckpoint(player)
\t\t\t\tend
\t\t\tend
\t\tend
\tend
end)

-- === ANIMATIONS-LOOP (Plattformen, Walzen, Kristalle, Krone, Wolken) ===
local elapsed = 0
local wrapMin = ${cloudWrapMin}
local wrapMax = ${cloudWrapMax}

RunService.Heartbeat:Connect(function(dt)
\telapsed += dt

\tfor _, mp in ipairs(movingParts) do
\t\tlocal offset = math.sin(elapsed * mp.speed + mp.phase) * mp.amp
\t\tlocal prevPos = mp.part.Position
\t\tlocal nextPos = mp.basePos + mp.axis * offset
\t\tmp.part.CFrame = CFrame.new(nextPos) * CFrame.Angles(0, mp.yaw, 0)
\t\tmp.part.AssemblyLinearVelocity = (nextPos - prevPos) / math.max(dt, 0.01)
\tend

\tfor _, sw in ipairs(sweeperPivots) do
\t\tsw.angle += sw.speed * dt
\t\tsw.bar.CFrame = CFrame.new(sw.center) * CFrame.Angles(0, sw.angle, 0)
\tend

\tfor _, fc in ipairs(floatingCrystals) do
\t\tfc.part.CFrame = CFrame.new(fc.basePos + Vector3.new(0, math.sin(elapsed * 2.4 + fc.phase) * 0.6, 0))
\t\t\t* CFrame.Angles(elapsed * 1.1, elapsed * 2.0, 0)
\tend

\tlocal crownCF = CFrame.new(crownCenter + Vector3.new(0, math.sin(elapsed * 2.5) * 1.1, 0)) * CFrame.Angles(0, elapsed * 1.35, 0)
\tfor k, cp in ipairs(crownParts) do
\t\tif k == 1 then
\t\t\tcp.part.CFrame = crownCF * CFrame.Angles(0, 0, math.pi / 2)
\t\telse
\t\t\tcp.part.CFrame = crownCF * CFrame.new(cp.off)
\t\tend
\tend

\tfor _, cl in ipairs(driftingClouds) do
\t\tlocal nx = cl.pos.X + cl.speed * dt
\t\tif nx > wrapMax then nx = wrapMin end
\t\tcl.pos = Vector3.new(nx, cl.pos.Y, cl.pos.Z)
\t\tfor _, bp in ipairs(cl.parts) do
\t\t\tbp.part.Position = cl.pos + bp.off
\t\tend
\tend
end)

print("Mega Obby KOMPLETT geladen: ${STAGES.length} Stufen, " .. #PLATFORMS .. " Plattformen, " .. #COINS .. " Münzen & alle Gebäude!")
`;
}

export function generateRobloxDoubleJumpScript(): string {
  return `--[[
  =====================================================================
  MEGA OBBY — DOPPELSPRUNG & TURBO-DASH (LocalScript)
  =====================================================================
  SO FÜGST DU ES EIN:
  1. Öffne im Roblox Studio Explorer: StarterPlayer -> StarterPlayerScripts
  2. Klicke auf "+" -> neues "LocalScript" einfügen
  3. Füge diesen Code ein -> fertig!
  - Leertaste in der Luft = Doppelsprung
  - Left Shift = Turbo-Dash (1.3s Cooldown)
]]

local UserInputService = game:GetService("UserInputService")
local Players = game:GetService("Players")

local player = Players.LocalPlayer
local canDoubleJump = false
local hasDoubleJumped = false
local dashReady = true

local function bindCharacter(character)
\tlocal humanoid = character:WaitForChild("Humanoid")
\tlocal hrp = character:WaitForChild("HumanoidRootPart")

\thumanoid.StateChanged:Connect(function(_, newState)
\t\tif newState == Enum.HumanoidStateType.Landed then
\t\t\tcanDoubleJump = false
\t\t\thasDoubleJumped = false
\t\telseif newState == Enum.HumanoidStateType.Freefall then
\t\t\tif not hasDoubleJumped then
\t\t\t\ttask.wait(0.12)
\t\t\t\tcanDoubleJump = true
\t\t\tend
\t\tend
\tend)

\tUserInputService.JumpRequest:Connect(function()
\t\tif humanoid:GetState() == Enum.HumanoidStateType.Freefall and canDoubleJump and not hasDoubleJumped then
\t\t\thasDoubleJumped = true
\t\t\tcanDoubleJump = false
\t\t\tlocal v = hrp.AssemblyLinearVelocity
\t\t\thrp.AssemblyLinearVelocity = Vector3.new(v.X, 58, v.Z)
\t\tend
\tend)

\tUserInputService.InputBegan:Connect(function(input, gameProcessed)
\t\tif gameProcessed then return end
\t\tif input.KeyCode == Enum.KeyCode.LeftShift and dashReady then
\t\t\tdashReady = false
\t\t\tlocal dir = humanoid.MoveDirection
\t\t\tif dir.Magnitude < 0.1 then
\t\t\t\tdir = hrp.CFrame.LookVector
\t\t\tend
\t\t\thrp.AssemblyLinearVelocity = Vector3.new(dir.X * 68, math.max(hrp.AssemblyLinearVelocity.Y, 6), dir.Z * 68)
\t\t\ttask.wait(1.3)
\t\t\tdashReady = true
\t\tend
\tend)
end

if player.Character then
\tbindCharacter(player.Character)
end
player.CharacterAdded:Connect(bindCharacter)
`;
}

/**
 * Generates a 100% copyright-free Roblox Studio Music LocalScript (Luau).
 * Plays an original upbeat sky-adventure loop using safe built-in client tones,
 * includes a mute toggle button on screen, and has an optional slot for any
 * royalty-free Creator Store rbxassetid:// audio ID.
 */
export function generateRobloxMusicScript(): string {
  return `--[[
  =====================================================================
  MEGA OBBY — COPYRIGHT-FREIE HINTERGRUNDMUSIK (LocalScript)
  =====================================================================
  100% Copyright-frei! Spielt eine selbst generierte fröhliche Obby-Melodie
  direkt mit den eingebauten Roblox-Client-Sounds (keine gelöschten/gesperrten IDs!).
  Inklusive Musik-AN/AUS-Button oben rechts im Spiel!

  SO FÜGST DU ES EIN:
  1. Öffne im Roblox Studio Explorer: StarterPlayer -> StarterPlayerScripts
  2. Klicke auf "+" -> neues "LocalScript" einfügen
  3. Diesen gesamten Code einfügen -> Play drücken!

  OPTIONAL: Wenn du einen eigenen lizenzfreien Song aus dem Roblox Creator Store
  abspielen willst, trage hier seine ID ein (z.B. "rbxassetid://1234567890"):
]]
local CUSTOM_ROYALTY_FREE_MUSIC_ID = ""

local Players = game:GetService("Players")
local SoundService = game:GetService("SoundService")

local player = Players.LocalPlayer
local playerGui = player:WaitForChild("PlayerGui")

local musicOn = true

-- Kleiner Musik-Button oben rechts
local gui = Instance.new("ScreenGui")
gui.Name = "MegaObbyMusicGui"
gui.ResetOnSpawn = false
gui.Parent = playerGui

local btn = Instance.new("TextButton")
btn.Name = "MusicToggleButton"
btn.Size = UDim2.new(0, 126, 0, 36)
btn.Position = UDim2.new(1, -142, 0, 14)
btn.BackgroundColor3 = Color3.fromRGB(15, 23, 42)
btn.BackgroundTransparency = 0.18
btn.TextColor3 = Color3.fromRGB(255, 255, 255)
btn.Font = Enum.Font.GothamBold
btn.TextSize = 14
btn.Text = "Musik: AN"
btn.Parent = gui

local corner = Instance.new("UICorner")
corner.CornerRadius = UDim.new(0, 10)
corner.Parent = btn

local customSound = nil
if CUSTOM_ROYALTY_FREE_MUSIC_ID ~= "" then
\tcustomSound = Instance.new("Sound")
\tcustomSound.Name = "CustomRoyaltyFreeMusic"
\tcustomSound.SoundId = CUSTOM_ROYALTY_FREE_MUSIC_ID
\tcustomSound.Looped = true
\tcustomSound.Volume = 0.35
\tcustomSound.Parent = SoundService
\tcustomSound:Play()
end

btn.MouseButton1Click:Connect(function()
\tmusicOn = not musicOn
\tbtn.Text = musicOn and "Musik: AN" or "Musik: AUS"
\tbtn.BackgroundColor3 = musicOn and Color3.fromRGB(15, 23, 42) or Color3.fromRGB(127, 29, 29)
\tif customSound then
\t\tcustomSound.Volume = musicOn and 0.35 or 0
\tend
end)

-- Wenn keine eigene ID gesetzt ist: eingebauter Copyright-freier Sequencer (126 BPM)
if CUSTOM_ROYALTY_FREE_MUSIC_ID == "" then
\tlocal baseNote = Instance.new("Sound")
\tbaseNote.Name = "ObbySynthTone"
\tbaseNote.SoundId = "rbxasset://sounds/electronicpingshort.wav"
\tbaseNote.Volume = 0.16
\tbaseNote.Parent = SoundService

\tlocal bassNote = Instance.new("Sound")
\tbassNote.Name = "ObbyBassTone"
\tbassNote.SoundId = "rbxasset://sounds/bass.wav"
\tbassNote.Volume = 0.22
\tbassNote.Parent = SoundService

\t-- MIDI-Noten (0 = Pause) -> 4 Takte: C -> G -> Am -> F
\tlocal melody = {
\t\t72, 0, 76, 0, 79, 0, 76, 74, 72, 0, 67, 0, 72, 74, 76, 0,
\t\t74, 0, 79, 0, 83, 0, 79, 76, 74, 0, 71, 0, 74, 76, 79, 0,
\t\t81, 0, 76, 0, 72, 0, 76, 79, 81, 0, 79, 0, 76, 74, 72, 0,
\t\t77, 0, 72, 0, 69, 0, 72, 77, 79, 0, 76, 0, 74, 0, 71, 0,
\t}
\tlocal bassRoots = { 48, 55, 57, 53 } -- C3, G3, A3, F3

\tlocal function pitchFromMidi(midi, refMidi)
\t\treturn math.pow(2, (midi - refMidi) / 12)
\tend

\ttask.spawn(function()
\t\tlocal step = 1
\t\twhile true do
\t\t\tif musicOn then
\t\t\t\tlocal note = melody[step]
\t\t\t\tif note and note > 0 then
\t\t\t\t\tbaseNote.PlaybackSpeed = pitchFromMidi(note, 72)
\t\t\t\t\tbaseNote:Play()
\t\t\t\tend
\t\t\t\tlocal beatInBar = (step - 1) % 16
\t\t\t\tif beatInBar % 4 == 0 or beatInBar == 10 or beatInBar == 14 then
\t\t\t\t\tlocal bar = math.floor((step - 1) / 16) + 1
\t\t\t\t\tlocal root = bassRoots[bar]
\t\t\t\t\tbassNote.PlaybackSpeed = pitchFromMidi(root + (beatInBar == 10 and 12 or 0), 48)
\t\t\t\t\tbassNote:Play()
\t\t\t\tend
\t\t\tend
\t\t\tstep = (step % #melody) + 1
\t\t\ttask.wait(0.119) -- 126 BPM Sechzehntel
\t\tend
\tend)
end
`;
}
