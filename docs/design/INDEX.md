# Design index

**Read-only references. Never edit, republish or comment on these artifacts.**

There is exactly one design artifact for this game (from `list_artifacts` with the query "Santa", 2026-12-20):

- **Santa's Most Wanted — Style foundation**
  - URL: https://claude.ai/artifact/1FkCvaA4KDHwLMx5D3CfqE
  - slug: `020f0a06-b4b6-4c50-ac83-a9a81a8ad01d` (Design canvas)
  - Each artboard is a file. Read one with the artifacts MCP: `read_file(slug, path="project/<File>.dc.html")`.

Rules: the A1–A4 foundation boards are already extracted into `STYLE.md`, so don't read them again.
Read at most 2 artboards per session, and only the one for the screen you are building.
"Shared · …" (Cmp*) boards are scene pieces that the numbered screens import. Read one only if the screen board alone isn't enough.

## Page 1 · Style foundation (extracted to STYLE.md)
| Board | File | Covers |
|---|---|---|
| A1 · Style guide | Main.dc.html | palette, type, lighting, filters |
| A2 · Character lineup | Characters.dc.html | all cast |
| A3 · Prop sheet | Props.dc.html | props |
| A4 · UI kit | UIKit.dc.html | buttons, panels, meters, controls, cards, dialogue, toasts, icons |

## Page 2 · Front end, Region 1, systems
| Board | File | Scene / milestone |
|---|---|---|
| 05 · Title screen | FETitle.dc.html | TitleScene (M13) |
| 06 · Breaking news intro | FEIntro.dc.html | IntroScene (M13) |
| 07 · World route map | FEMap.dc.html | WorldMapScene (M8) |
| 08 · Village exterior | R1Exterior.dc.html | ExteriorScene R1 (M1, M3, M9) |
| 09 · Chimney riddle lock | R1Riddle.dc.html | ui/riddle (M7) |
| 10 · Cottage interior | R1Interior.dc.html | InteriorScene R1 (M5) |
| 11 · Letter + gift choice | R1Letter.dc.html | ui/letter + gift picker (M7) |
| 19 · HUD in detail | SysHud.dc.html | ui/hud (M3) |
| 20 · Combat abilities | SysCombat.dc.html | combat + abilities VFX/UI (M6) |
| 21 · Talk your way out | SysTalk.dc.html | ui/dialogue (M7) |
| 22 · Upgrade draft | SysUpgrade.dc.html | ui/upgrade cards (M8) |
| 23 · Arrest / game over | SysArrest.dc.html | ui/arrest (M4) |
| 24 · Dawn summary | SysDawn.dc.html | SummaryScene (M8) |
| 25 · Pause + settings | SysPause.dc.html | ui/menus pause (M13) |
| Shared · HUD | CmpHud.dc.html | HUD piece used in 08/10/19 |
| Shared · Village scene | CmpVillage.dc.html | R1 exterior scene piece |
| Shared · Cottage interior | CmpCottage.dc.html | R1 interior scene piece |

## Page 3 · Regions 2–4, ending
| Board | File | Scene / milestone |
|---|---|---|
| 12 · City rooftops | R2Exterior.dc.html | ExteriorScene R2 (M10) |
| 13 · City apartment | R2Interior.dc.html | InteriorScene R2 (M10) |
| 14 · Kerala backwaters | R3Exterior.dc.html | ExteriorScene R3 (M11) |
| 15 · Kerala home | R3Interior.dc.html | InteriorScene R3 (M11) |
| 16 · Aunty dialogue | R3Aunty.dc.html | Aunty dialogue (M11) |
| 17 · North Pole HQ raid | R4Exterior.dc.html | ExteriorScene R4 (M12) |
| 18 · Krampus arena | R4Boss.dc.html | BossScene (M12) |
| 26 · Victory ending | EndVictory.dc.html | EndingScene (M13) |
| 27 · Credits | EndCredits.dc.html | credits (M13) |
| Shared · City rooftops | CmpCity.dc.html | R2 scene piece |
| Shared · City apartment | CmpFlat.dc.html | R2 interior piece |
| Shared · Kerala backwaters | CmpKerala.dc.html | R3 scene piece |
| Shared · Kerala home | CmpKeralaHome.dc.html | R3 interior piece |
| Shared · North Pole HQ | CmpPole.dc.html | R4 scene piece |
| Shared · Krampus arena | CmpArena.dc.html | boss arena piece |
