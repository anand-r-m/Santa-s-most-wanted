# Assets inventory (public/assets/)

All paths relative to `public/assets/`. Sizes are bounding boxes in Kenney units (metres, x = width, y = height, z = depth; origin at the base, y-min 0 unless stated). Everything is CC0 (see docs/CREDITS.md). Generated with `scripts/inventory.mjs`; models were optimized with `scripts/optimize-models.sh`.

## Scale and conventions

- Kenney scale: a road/floor tile is 1 x 1; a mini-character is ~0.7-0.85 high (about 0.4 tile); a small city building is ~0.9 x 1.3; a holiday tree is 1.9 high; furniture is ~0.5-1.3. Pick ONE global scale factor (e.g. 2.0-2.5) for the whole world and apply it to everything (characters included) so proportions stay as shipped.
- All models are GLB with embedded textures, materials keep their original names, no draco/meshopt, no instancing extension, no merged meshes. Geometry is quantized (KHR_mesh_quantization) except characters (not quantized, to keep skinning safe). three.js GLTFLoader reads these natively.
- Bounding boxes of characters are bind-pose bounds; width is inflated by the arms (the figure is ~0.35-0.5 wide in reality).

### Texture / material notes per pack (important for tinting)

- **characters (Kenney Mini Characters)**: ONE material `colormap` on two skinned meshes (`body-mesh`, `head-mesh`), a 512x512 palette atlas (`colormap` texture, baseColorTexture) shared by all characters (each GLB embeds its own copy). Skin/clothes/hair are different UV regions of the atlas, so recolouring per body part needs either a per-character cloned material with a tint (colour multiply on `material.color`, affects everything) or swapping to a custom canvas-painted texture. Per-part tint is not possible by material name. Clone the material per character instance before tinting. Accessories (hat, beard, bag) must be added as separate meshes attached to the `head` / `torso` / `arm-*` nodes.
- **holiday (Kenney Holiday Kit)**: every model uses the single material `colormap` (palette atlas texture, embedded per file). Clone material before tinting; per-part colours are fixed in the atlas.
- **city (Kenney City Kits: commercial, suburban, roads)**: every model uses the single material `colormap` (shared palette atlas). Same advice as holiday.
- **furniture (Kenney Furniture Kit)**: NO textures; flat-colour named materials: `wood`, `woodDark`, `metal`, `metalDark`, `metalMedium`, `metalLight`, `carpet`, `carpetWhite`, `glass` (BLEND), `lamp`, `plant`, `_defaultMat`, ... Easy to tint by material name (traverse mesh, match `material.name`, clone then set `.color`).
- **nature (Kenney Nature Kit)**: NO textures; flat-colour named materials: `grass`, `dirt`, `woodBark`, `woodBarkDark`, `leafsGreen`, `leafsDark`, `stone`, `wood`, `colorRed`, `_defaultMat`, ... Tint snow onto trees by overriding `leafsGreen`/`grass` colours to white-ish by name.
- Characters are all at y-min 0 (facing direction not verified; Kenney default is +Z, rotate if needed). Animations are the same 32 clips on every character (listed once below).

## Character rig (all 20 characters identical)

Animation clips (32): static, idle, walk, sprint, jump, fall, crouch, sit, drive, die, pick-up, emote-yes, emote-no, holding-right, holding-left, holding-both, holding-right-shoot, holding-left-shoot, holding-both-shoot, attack-melee-right, attack-melee-left, attack-kick-right, attack-kick-left, interact-right, interact-left, wheelchair-sit, wheelchair-look-left, wheelchair-look-right, wheelchair-move-forward, wheelchair-move-back, wheelchair-move-left, wheelchair-move-right.

Node hierarchy: group `<character-name>` containing `root` (the bone hierarchy: `root` > `leg-left`, `leg-right`, `torso`; `torso` > `arm-left`, `arm-right`, `head`) and, as siblings of `root`, the two skinned meshes `body-mesh`, `head-mesh` (one shared skeleton). Head attach point: node `head`; hands: `arm-left` / `arm-right` (tip of arm; no separate hand bone); torso/spine: `torso`; root: `root`. Clip lengths: idle 1.33 s, walk 0.67 s, sprint 0.5 s, die 0.33 s, crouch 0.17 s (pose-like, 1-2 keyframes), attack-melee 0.42 s, interact 0.67 s, pick-up 0.33 s, emote-yes/no 0.67 s.
Suggested mapping (by looks, unverified): male-a..g and female-a..f are civilians (use for Santa, kid, aunty, parent, grandpa, YouTuber, camera dad); soldier/worker/knight/raider = agent-like or elite agent; zombie/robot/alien = oddballs. Elf: scale down a female/male character.


## models/characters

- models/characters/character_alien.glb | 0.77 x 0.7 x 0.34 m | mats: colormap
- models/characters/character_female_a.glb | 1.1 x 0.78 x 0.5 m | mats: colormap
- models/characters/character_female_b.glb | 0.77 x 0.72 x 0.42 m | mats: colormap
- models/characters/character_female_c.glb | 0.77 x 0.78 x 0.5 m | mats: colormap
- models/characters/character_female_d.glb | 0.77 x 0.78 x 0.5 m | mats: colormap
- models/characters/character_female_e.glb | 0.77 x 0.72 x 0.53 m | mats: colormap
- models/characters/character_female_f.glb | 0.77 x 0.67 x 0.44 m | mats: colormap
- models/characters/character_knight.glb | 0.77 x 0.81 x 0.49 m | mats: colormap
- models/characters/character_male_a.glb | 0.77 x 0.67 x 0.34 m | mats: colormap
- models/characters/character_male_b.glb | 0.77 x 0.66 x 0.39 m | mats: colormap
- models/characters/character_male_c.glb | 0.77 x 0.79 x 0.46 m | mats: colormap
- models/characters/character_male_d.glb | 0.77 x 0.72 x 0.34 m | mats: colormap
- models/characters/character_male_e.glb | 0.77 x 0.68 x 0.34 m | mats: colormap
- models/characters/character_male_f.glb | 0.77 x 0.67 x 0.34 m | mats: colormap
- models/characters/character_male_g.glb | 0.77 x 0.67 x 0.4 m | mats: colormap
- models/characters/character_raider.glb | 0.77 x 0.72 x 0.53 m | mats: colormap
- models/characters/character_robot.glb | 0.77 x 0.84 x 0.32 m | mats: colormap
- models/characters/character_soldier.glb | 0.77 x 0.75 x 0.59 m | mats: colormap
- models/characters/character_worker.glb | 0.77 x 0.82 x 0.46 m | mats: colormap
- models/characters/character_zombie.glb | 0.77 x 0.67 x 0.34 m | mats: colormap

## models/city

- models/city/building_a.glb | 0.88 x 1.29 x 0.94 m | mats: colormap
- models/city/building_b.glb | 0.97 x 1.29 x 0.94 m | mats: colormap
- models/city/building_c.glb | 0.88 x 0.89 x 1.09 m | mats: colormap
- models/city/building_d.glb | 0.84 x 1.29 x 0.9 m | mats: colormap
- models/city/building_e.glb | 1.64 x 0.89 x 1.01 m | mats: colormap
- models/city/building_f.glb | 0.84 x 1.69 x 1.03 m | mats: colormap
- models/city/building_g.glb | 0.97 x 1.69 x 0.92 m | mats: colormap
- models/city/building_h.glb | 0.88 x 1.29 x 1.01 m | mats: colormap
- models/city/building_skyscraper_a.glb | 1.36 x 2.88 x 1.36 m | mats: colormap
- models/city/building_skyscraper_b.glb | 1.36 x 4.48 x 1.36 m | mats: colormap
- models/city/building_type_a.glb | 1.3 x 0.83 x 1.03 m | mats: colormap
- models/city/building_type_b.glb | 1.83 x 1.14 x 1.14 m | mats: colormap
- models/city/building_type_c.glb | 1.29 x 1.03 x 1.03 m | mats: colormap
- models/city/building_type_d.glb | 1.76 x 1.24 x 1.03 m | mats: colormap
- models/city/building_type_e.glb | 1.3 x 1.14 x 1.03 m | mats: colormap
- models/city/building_type_f.glb | 1.43 x 1.14 x 1.41 m | mats: colormap
- models/city/building_type_g.glb | 1.45 x 0.77 x 1.18 m | mats: colormap
- models/city/building_type_h.glb | 1.3 x 0.74 x 0.92 m | mats: colormap
- models/city/construction_barrier.glb | 0.14 x 0.13 x 0.22 m | mats: colormap
- models/city/construction_cone.glb | 0.08 x 0.09 x 0.08 m | mats: colormap
- models/city/detail_awning.glb | 0.4 x 0.4 x 0.15 m | mats: colormap
- models/city/detail_awning_wide.glb | 0.8 x 0.4 x 0.15 m | mats: colormap
- models/city/detail_parasol_a.glb | 0.35 x 0.45 x 0.4 m | mats: colormap
- models/city/driveway_short.glb | 0.36 x 0.01 x 0.2 m | mats: colormap
- models/city/dumpster.glb | 0.28 x 0.21 x 0.37 m | mats: colormap
- models/city/electricity_pole.glb | 0.58 x 0.53 x 0.21 m | mats: colormap
- models/city/electricity_wires.glb | 0.51 x 0.06 x 0.18 m | y-min 0.44 | mats: colormap
- models/city/fence.glb | 0.48 x 0.27 x 0.07 m | mats: colormap
- models/city/light_curved.glb | 0.05 x 0.67 x 0.22 m | mats: colormap
- models/city/light_square.glb | 0.05 x 0.6 x 0.24 m | mats: colormap
- models/city/low_detail_building_a.glb | 0.5 x 2 x 0.5 m | mats: colormap
- models/city/low_detail_building_b.glb | 0.5 x 2.23 x 0.5 m | mats: colormap
- models/city/low_detail_building_c.glb | 0.5 x 2.25 x 0.5 m | mats: colormap
- models/city/low_detail_building_wide_a.glb | 1 x 1.1 x 0.5 m | mats: colormap
- models/city/path_short.glb | 0.2 x 0.01 x 0.2 m | mats: colormap
- models/city/planter.glb | 0.4 x 0.18 x 0.3 m | mats: colormap
- models/city/road_bend.glb | 1 x 0.02 x 1 m | mats: colormap
- models/city/road_crossing.glb | 1 x 0.02 x 1 m | mats: colormap
- models/city/road_crossroad.glb | 1 x 0.02 x 1 m | mats: colormap
- models/city/road_end.glb | 1 x 0.02 x 1 m | mats: colormap
- models/city/road_intersection.glb | 1 x 0.02 x 1 m | mats: colormap
- models/city/road_side.glb | 1 x 0.02 x 1.31 m | mats: colormap
- models/city/road_sign_stop.glb | 0.08 x 0.49 x 0.14 m | mats: colormap
- models/city/road_sign_street.glb | 0.2 x 0.48 x 0.2 m | mats: colormap
- models/city/road_square.glb | 1 x 0.02 x 1 m | mats: colormap
- models/city/road_straight.glb | 1 x 0.02 x 1 m | mats: colormap
- models/city/road_straight_barrier.glb | 1 x 0.08 x 1 m | mats: colormap
- models/city/sign_highway.glb | 0.13 x 0.71 x 1 m | mats: colormap
- models/city/tile_low.glb | 1 x 0.02 x 1 m | mats: colormap
- models/city/traffic_light.glb | 0.12 x 0.51 x 0.09 m | mats: colormap
- models/city/tree_large.glb | 0.21 x 0.77 x 0.24 m | mats: colormap
- models/city/tree_small.glb | 0.21 x 0.57 x 0.24 m | mats: colormap

## models/furniture

- models/furniture/bathroom_sink.glb | 0.34 x 0.56 x 0.29 m | y-min -0.4 | mats: _defaultMat, metalLight, carpetWhite
- models/furniture/bathtub.glb | 1.19 x 0.42 x 0.56 m | mats: carpetWhite, metalLight, metalDark
- models/furniture/bear.glb | 0.39 x 0.45 x 0.25 m | mats: fur, wood, metalDark
- models/furniture/bed_bunk.glb | 0.57 x 0.85 x 1.1 m | mats: wood, carpetWhite, carpet
- models/furniture/bed_double.glb | 0.96 x 0.37 x 1.13 m | mats: carpetWhite, wood, metal, carpet
- models/furniture/bed_single.glb | 0.57 x 0.37 x 1.13 m | mats: carpetWhite, wood, metal, carpet
- models/furniture/bookcase_closed.glb | 0.4 x 0.85 x 0.25 m | mats: wood
- models/furniture/bookcase_closed_doors.glb | 0.4 x 0.85 x 0.25 m | mats: wood, metal
- models/furniture/bookcase_open.glb | 0.4 x 0.88 x 0.25 m | mats: wood
- models/furniture/books.glb | 0.15 x 0.1 x 0.09 m | mats: carpetDarker, carpetWhite, plant, metal
- models/furniture/cabinet_bed.glb | 0.27 x 0.23 x 0.22 m | mats: wood, metal
- models/furniture/cabinet_television.glb | 0.8 x 0.31 x 0.25 m | mats: wood
- models/furniture/cardboard_box_closed.glb | 0.21 x 0.28 x 0.21 m | mats: wood, woodDark
- models/furniture/chair.glb | 0.2 x 0.47 x 0.2 m | mats: wood
- models/furniture/chair_cushion.glb | 0.2 x 0.46 x 0.2 m | mats: wood, carpet
- models/furniture/chair_desk.glb | 0.33 x 0.61 x 0.31 m | mats: metalMedium, carpet
- models/furniture/coat_rack.glb | 0.45 x 0.28 x 0.13 m | mats: metalMedium, wood
- models/furniture/computer_screen.glb | 0.39 x 0.29 x 0.1 m | mats: metalDark, metal
- models/furniture/desk.glb | 0.73 x 0.38 x 0.39 m | mats: wood, metal
- models/furniture/doorway.glb | 0.49 x 1.01 x 0.11 m | mats: wood, metal
- models/furniture/doorway_front.glb | 0.49 x 1.01 x 0.11 m | mats: carpetWhite, metal, metalDark, glass
- models/furniture/floor_corner.glb | 0.55 x 0.05 x 0.55 m | mats: wood
- models/furniture/floor_full.glb | 1 x 0.05 x 1 m | mats: wood
- models/furniture/floor_half.glb | 0.5 x 0.05 x 1 m | mats: wood
- models/furniture/kitchen_bar.glb | 0.43 x 0.42 x 0.21 m | mats: wood, metal, woodDark
- models/furniture/kitchen_cabinet.glb | 0.43 x 0.45 x 0.45 m | mats: metal, wood, woodDark
- models/furniture/kitchen_cabinet_upper.glb | 0.43 x 0.39 x 0.22 m | mats: wood, woodDark, metal
- models/furniture/kitchen_fridge.glb | 0.43 x 0.92 x 0.29 m | mats: metalLight, metalDark, metal, glass
- models/furniture/kitchen_fridge_large.glb | 0.52 x 0.92 x 0.41 m | mats: metalLight, metalMedium
- models/furniture/kitchen_sink.glb | 0.43 x 0.49 x 0.45 m | mats: wood, metal, metalDark, metalLight, _defaultMat, woodDark
- models/furniture/kitchen_stove.glb | 0.43 x 0.45 x 0.45 m | mats: metal, wood, metalDark, carpetWhite, glass
- models/furniture/lamp_round_floor.glb | 0.15 x 0.86 x 0.18 m | mats: metal, lamp
- models/furniture/lamp_round_table.glb | 0.15 x 0.31 x 0.18 m | mats: metal, lamp
- models/furniture/lamp_square_table.glb | 0.12 x 0.29 x 0.12 m | mats: lamp, metal
- models/furniture/lamp_wall.glb | 0.23 x 0.09 x 0.15 m | mats: metal, lamp
- models/furniture/laptop.glb | 0.26 x 0.16 x 0.24 m | mats: metalDark, metal, metalMedium
- models/furniture/lounge_chair.glb | 0.49 x 0.46 x 0.41 m | mats: carpet, wood
- models/furniture/lounge_chair_relax.glb | 0.49 x 0.63 x 0.67 m | mats: metal, carpet, wood
- models/furniture/lounge_sofa.glb | 0.98 x 0.46 x 0.41 m | mats: carpet, wood
- models/furniture/lounge_sofa_corner.glb | 0.98 x 0.46 x 0.98 m | mats: carpet, wood
- models/furniture/lounge_sofa_long.glb | 0.98 x 0.46 x 0.82 m | mats: carpet, wood
- models/furniture/pillow.glb | 0.23 x 0.22 x 0.09 m | mats: carpet
- models/furniture/plant_small1.glb | 0.09 x 0.14 x 0.09 m | mats: wood, plant
- models/furniture/potted_plant.glb | 0.21 x 0.65 x 0.24 m | mats: wood, woodDark, plant
- models/furniture/radio.glb | 0.31 x 0.23 x 0.1 m | mats: metalMedium, wood, metal
- models/furniture/rug_doormat.glb | 0.43 x 0.01 x 0.24 m | mats: wood
- models/furniture/rug_rectangle.glb | 1.57 x 0.01 x 0.92 m | mats: carpet, carpetDarker
- models/furniture/rug_round.glb | 0.92 x 0.01 x 0.92 m | mats: carpet, carpetDarker
- models/furniture/shower.glb | 0.56 x 1.09 x 0.58 m | mats: carpetWhite, metalDark, glass, metal
- models/furniture/side_table.glb | 0.53 x 0.38 x 0.22 m | mats: wood, _defaultMat
- models/furniture/stairs.glb | 1.82 x 1.34 x 0.79 m | mats: wood, woodDark
- models/furniture/table.glb | 0.84 x 0.33 x 0.45 m | mats: wood
- models/furniture/table_cloth.glb | 0.84 x 0.33 x 0.45 m | mats: wood, carpet
- models/furniture/table_coffee.glb | 0.66 x 0.23 x 0.4 m | mats: wood
- models/furniture/table_round.glb | 0.69 x 0.37 x 0.8 m | y-min -0.27 | mats: wood
- models/furniture/television_modern.glb | 0.68 x 0.45 x 0.13 m | mats: metalDark, metal
- models/furniture/television_vintage.glb | 0.41 x 0.27 x 0.27 m | mats: metal, wood, metalMedium, metalDark
- models/furniture/toilet.glb | 0.31 x 0.45 x 0.48 m | mats: carpetWhite, metalLight, metalDark, _defaultMat
- models/furniture/trashcan.glb | 0.21 x 0.43 x 0.23 m | mats: metal, metalDark
- models/furniture/wall.glb | 1 x 1.29 x 0.05 m | mats: wood, _defaultMat, metalDark
- models/furniture/wall_corner.glb | 0.55 x 1.29 x 0.55 m | mats: metalDark, _defaultMat, wood
- models/furniture/wall_doorway.glb | 1 x 1.29 x 0.09 m | mats: _defaultMat, wood, metalDark
- models/furniture/wall_half.glb | 0.5 x 1.29 x 0.05 m | mats: wood, _defaultMat, metalDark
- models/furniture/wall_window.glb | 1 x 1.29 x 0.09 m | mats: wood, metalDark, _defaultMat, glass

## models/holiday

- models/holiday/bench.glb | 1.12 x 0.73 x 0.63 m | mats: colormap
- models/holiday/bench_short.glb | 0.62 x 0.73 x 0.63 m | mats: colormap
- models/holiday/cabin_corner.glb | 0.15 x 1 x 0.15 m | mats: colormap
- models/holiday/cabin_corner_bottom.glb | 0.25 x 1 x 0.25 m | mats: colormap
- models/holiday/cabin_corner_logs.glb | 0.35 x 1 x 0.35 m | mats: colormap
- models/holiday/cabin_door_rotate.glb | 1 x 1 x 0.4 m | mats: colormap | anims(3): open,close,open-and-close | nodes: cabin-door-rotate,door,,
- models/holiday/cabin_doorway.glb | 1 x 1 x 0.4 m | mats: colormap
- models/holiday/cabin_doorway_center.glb | 1 x 0.2 x 0.4 m | y-min 0.8 | mats: colormap
- models/holiday/cabin_fence.glb | 1.1 x 0.4 x 0.2 m | mats: colormap
- models/holiday/cabin_roof.glb | 1.28 x 1.42 x 1.4 m | y-min -0.14 | mats: colormap
- models/holiday/cabin_roof_chimney.glb | 1.28 x 1.42 x 1.4 m | y-min -0.14 | mats: colormap
- models/holiday/cabin_roof_corner.glb | 1.31 x 1.62 x 1.31 m | y-min -0.14 | mats: colormap
- models/holiday/cabin_roof_dormer.glb | 1.28 x 1.21 x 1.1 m | mats: colormap
- models/holiday/cabin_roof_point.glb | 1.49 x 1.42 x 1.4 m | y-min -0.09 | mats: colormap
- models/holiday/cabin_roof_snow.glb | 1.31 x 1.48 x 1.4 m | y-min -0.14 | mats: colormap
- models/holiday/cabin_roof_snow_chimney.glb | 1.31 x 1.48 x 1.4 m | y-min -0.14 | mats: colormap
- models/holiday/cabin_roof_snow_corner.glb | 1.34 x 1.62 x 1.34 m | y-min -0.14 | mats: colormap
- models/holiday/cabin_roof_snow_point.glb | 1.59 x 1.52 x 1.4 m | y-min -0.09 | mats: colormap
- models/holiday/cabin_wall.glb | 1 x 1 x 0.3 m | mats: colormap
- models/holiday/cabin_wall_low.glb | 1 x 0.4 x 0.3 m | mats: colormap
- models/holiday/cabin_wall_roof.glb | 1 x 1 x 0.3 m | mats: colormap
- models/holiday/cabin_wall_wreath.glb | 1 x 1 x 0.41 m | mats: colormap
- models/holiday/cabin_window_a.glb | 1 x 1 x 0.54 m | mats: colormap
- models/holiday/cabin_window_b.glb | 1 x 1 x 0.54 m | mats: colormap
- models/holiday/cabin_window_large.glb | 1 x 1 x 0.7 m | mats: colormap
- models/holiday/candy_cane_green.glb | 0.3 x 0.45 x 0.1 m | mats: colormap
- models/holiday/candy_cane_red.glb | 0.3 x 0.45 x 0.1 m | mats: colormap
- models/holiday/festivus_pole.glb | 0.5 x 1.4 x 0.5 m | mats: colormap
- models/holiday/floor_stone.glb | 1 x 0.07 x 1 m | mats: colormap
- models/holiday/floor_wood.glb | 1 x 0.07 x 1 m | mats: colormap
- models/holiday/floor_wood_snow.glb | 1 x 0.07 x 1 m | mats: colormap
- models/holiday/gingerbread_man.glb | 0.34 x 0.38 x 0.08 m | mats: colormap
- models/holiday/gingerbread_woman.glb | 0.34 x 0.4 x 0.12 m | mats: colormap
- models/holiday/lantern.glb | 0.53 x 1.74 x 0.45 m | mats: colormap
- models/holiday/lantern_hanging.glb | 0.43 x 0.67 x 0.42 m | y-min -0.57 | mats: colormap
- models/holiday/lights_colored.glb | 1.01 x 0.32 x 0.06 m | mats: colormap
- models/holiday/lights_green.glb | 1.01 x 0.32 x 0.06 m | mats: colormap
- models/holiday/lights_red.glb | 1.01 x 0.32 x 0.06 m | mats: colormap
- models/holiday/nutcracker.glb | 0.55 x 1.08 x 0.35 m | mats: colormap
- models/holiday/present_a_cube.glb | 0.45 x 0.57 x 0.45 m | mats: colormap
- models/holiday/present_a_rectangle.glb | 0.65 x 0.42 x 0.45 m | mats: colormap
- models/holiday/present_a_round.glb | 0.55 x 0.57 x 0.55 m | mats: colormap
- models/holiday/present_b_cube.glb | 0.45 x 0.47 x 0.45 m | mats: colormap
- models/holiday/present_b_rectangle.glb | 0.65 x 0.47 x 0.45 m | mats: colormap
- models/holiday/present_b_round.glb | 0.55 x 0.47 x 0.55 m | mats: colormap
- models/holiday/reindeer.glb | 0.63 x 1.12 x 1.07 m | mats: colormap
- models/holiday/rocks_large.glb | 3.14 x 1.71 x 2.69 m | mats: colormap
- models/holiday/rocks_medium.glb | 1.98 x 0.88 x 1.72 m | mats: colormap
- models/holiday/rocks_small.glb | 1.54 x 0.65 x 1.41 m | mats: colormap
- models/holiday/sled.glb | 0.62 x 0.38 x 1 m | mats: colormap
- models/holiday/sled_long.glb | 0.62 x 0.38 x 1 m | mats: colormap
- models/holiday/snow_bunker.glb | 1.94 x 0.41 x 1.35 m | mats: colormap
- models/holiday/snow_flat.glb | 1.86 x 0.1 x 1.45 m | mats: colormap
- models/holiday/snow_flat_large.glb | 3.09 x 0.1 x 2.41 m | mats: colormap
- models/holiday/snow_pile.glb | 0.99 x 0.2 x 1.11 m | mats: colormap
- models/holiday/snowflake_a.glb | 0.35 x 0.4 x 0.09 m | mats: colormap
- models/holiday/snowman.glb | 1.1 x 1.06 x 0.69 m | mats: colormap
- models/holiday/snowman_hat.glb | 1.08 x 1.36 x 0.69 m | mats: colormap
- models/holiday/sock_green.glb | 0.31 x 0.62 x 0.2 m | y-min 0.02 | mats: colormap
- models/holiday/sock_red.glb | 0.31 x 0.62 x 0.2 m | y-min 0.02 | mats: colormap
- models/holiday/sock_red_cane.glb | 0.42 x 0.73 x 0.25 m | y-min 0.02 | mats: colormap
- models/holiday/tree.glb | 1.19 x 1.92 x 1.19 m | mats: colormap
- models/holiday/tree_decorated.glb | 1.19 x 2.29 x 1.19 m | mats: colormap
- models/holiday/tree_decorated_snow.glb | 1.25 x 2.29 x 1.25 m | mats: colormap
- models/holiday/tree_snow_a.glb | 1.19 x 1.92 x 1.19 m | mats: colormap
- models/holiday/tree_snow_b.glb | 1.25 x 1.97 x 1.25 m | mats: colormap
- models/holiday/tree_snow_c.glb | 1.19 x 1.92 x 1.19 m | mats: colormap
- models/holiday/wreath.glb | 0.67 x 0.76 x 0.26 m | mats: colormap
- models/holiday/wreath_decorated.glb | 0.67 x 0.76 x 0.26 m | mats: colormap

## models/nature

- models/nature/campfire_logs.glb | 0.29 x 0.06 x 0.29 m | y-min -0.05 | mats: wood, woodDark
- models/nature/canoe.glb | 0.3 x 0.18 x 1.15 m | y-min -0.05 | mats: leafsFall, wood
- models/nature/cliff_rock.glb | 1 x 1 x 0.17 m | y-min -0.05 | mats: dirt
- models/nature/cliff_stone.glb | 1 x 1 x 0.17 m | y-min -0.05 | mats: stone
- models/nature/cliff_top_rock.glb | 1 x 1 x 0.27 m | y-min -0.05 | mats: grass, dirt
- models/nature/fence_gate.glb | 1 x 0.35 x 0.07 m | y-min -0.05 | mats: wood, woodDark, stone
- models/nature/fence_planks.glb | 1 x 0.35 x 0.1 m | y-min -0.05 | mats: wood
- models/nature/fence_simple.glb | 1 x 0.35 x 0.07 m | y-min -0.05 | mats: wood, woodDark
- models/nature/flower_red_a.glb | 0.16 x 0.29 x 0.18 m | y-min -0.05 | mats: grass, colorRed
- models/nature/flower_yellow_a.glb | 0.16 x 0.19 x 0.18 m | y-min -0.05 | mats: grass, colorYellow
- models/nature/grass.glb | 0.38 x 0.25 x 0.39 m | y-min -0.05 | mats: grass
- models/nature/grass_large.glb | 0.41 x 0.25 x 0.41 m | y-min -0.05 | mats: grass
- models/nature/grass_leafs.glb | 0.23 x 0.14 x 0.26 m | y-min -0.05 | mats: grass
- models/nature/ground_grass.glb | 1 x 0 x 1 m | y-min -0.05 | mats: grass
- models/nature/ground_path_bend.glb | 1 x 0.05 x 1 m | y-min -0.1 | mats: dirt, grass, dirtDark
- models/nature/ground_path_straight.glb | 1 x 0.05 x 1 m | y-min -0.1 | mats: dirtDark, grass, dirt
- models/nature/hanging_moss.glb | 0.16 x 0.48 x 0.03 m | y-min -0.05 | mats: grass
- models/nature/log.glb | 0.23 x 0.17 x 0.71 m | y-min -0.05 | mats: woodBark, woodInner
- models/nature/log_stack.glb | 0.42 x 0.35 x 0.71 m | y-min -0.05 | mats: woodBark, woodInner
- models/nature/mushroom_red.glb | 0.17 x 0.2 x 0.2 m | y-min -0.05 | mats: _defaultMat, colorRed
- models/nature/plant_bush.glb | 0.4 x 0.24 x 0.4 m | y-min -0.05 | mats: grass
- models/nature/plant_bush_large.glb | 0.37 x 0.24 x 0.34 m | y-min -0.05 | mats: grass
- models/nature/plant_bush_small.glb | 0.38 x 0.21 x 0.34 m | y-min -0.05 | mats: grass
- models/nature/platform_grass.glb | 0.89 x 0.08 x 0.72 m | y-min -0.05 | mats: dirt, grass
- models/nature/rock_large_a.glb | 0.78 x 0.26 x 1.02 m | y-min -0.05 | mats: dirt, grass
- models/nature/rock_large_b.glb | 0.77 x 0.43 x 1.02 m | y-min -0.05 | mats: dirt, _defaultMat, grass
- models/nature/rock_small_a.glb | 0.36 x 0.19 x 0.36 m | y-min -0.05 | mats: grass, dirt
- models/nature/rock_small_b.glb | 0.36 x 0.18 x 0.36 m | y-min -0.05 | mats: grass, dirt
- models/nature/rock_tall_a.glb | 0.98 x 1 x 0.68 m | y-min -0.05 | mats: dirt, grass, _defaultMat
- models/nature/sign.glb | 0.3 x 0.41 x 0.07 m | y-min -0.05 | mats: wood, woodDark, _defaultMat
- models/nature/statue_column.glb | 0.3 x 1 x 0.3 m | y-min -0.05 | mats: stoneDark, stone, _defaultMat
- models/nature/stone_large_a.glb | 0.78 x 0.26 x 1.02 m | y-min -0.05 | mats: stone
- models/nature/stone_small_a.glb | 0.36 x 0.19 x 0.36 m | y-min -0.05 | mats: stone
- models/nature/stump_old.glb | 0.36 x 0.27 x 0.37 m | y-min -0.05 | mats: woodBark
- models/nature/stump_round.glb | 0.32 x 0.21 x 0.37 m | y-min -0.05 | mats: woodBark, woodInner
- models/nature/tent_small_open.glb | 0.55 x 0.56 x 0.67 m | y-min -0.05 | mats: colorRed, colorRedDark, wood
- models/nature/tree_cone.glb | 0.53 x 1.43 x 0.53 m | y-min -0.05 | mats: woodBark, leafsGreen
- models/nature/tree_default.glb | 0.75 x 1.71 x 0.65 m | y-min -0.05 | mats: woodBark, leafsGreen
- models/nature/tree_fat.glb | 0.76 x 1.15 x 0.65 m | y-min -0.05 | mats: leafsGreen, woodBark
- models/nature/tree_oak.glb | 0.64 x 1.23 x 0.74 m | y-min -0.05 | mats: leafsGreen, woodBark
- models/nature/tree_palm.glb | 0.94 x 1.51 x 1.01 m | y-min -0.05 | mats: woodBark, leafsGreen
- models/nature/tree_palm_bend.glb | 0.94 x 1.38 x 1.01 m | y-min -0.05 | mats: leafsGreen, woodBark
- models/nature/tree_palm_short.glb | 1.03 x 1.06 x 1.03 m | y-min -0.05 | mats: leafsGreen, woodBark
- models/nature/tree_palm_tall.glb | 1.03 x 1.36 x 1.03 m | y-min -0.05 | mats: leafsGreen, woodBark
- models/nature/tree_pine_default_a.glb | 0.53 x 1.55 x 0.53 m | y-min -0.05 | mats: leafsDark, woodBarkDark
- models/nature/tree_pine_ground_a.glb | 0.48 x 0.91 x 0.55 m | y-min -0.05 | mats: leafsDark
- models/nature/tree_pine_round_a.glb | 0.62 x 1.37 x 0.71 m | y-min -0.05 | mats: woodBarkDark, leafsDark
- models/nature/tree_pine_small_a.glb | 0.5 x 0.97 x 0.5 m | y-min -0.05 | mats: leafsDark, woodBarkDark
- models/nature/tree_pine_small_b.glb | 0.39 x 1.01 x 0.39 m | y-min -0.05 | mats: leafsDark, woodBarkDark
- models/nature/tree_pine_tall_a.glb | 0.39 x 1.53 x 0.39 m | y-min -0.05 | mats: woodBarkDark, leafsDark
- models/nature/tree_pine_tall_b.glb | 0.39 x 1.93 x 0.39 m | y-min -0.05 | mats: leafsDark, woodBarkDark
- models/nature/tree_simple.glb | 0.35 x 1.52 x 0.41 m | y-min -0.05 | mats: leafsGreen, woodBark
- models/nature/tree_small.glb | 0.35 x 1.11 x 0.41 m | y-min -0.05 | mats: woodBark, leafsGreen

Note: models/holiday/cabin_door_rotate.glb has its own animation clips `open`, `close`, `open-and-close` (node `door`). Other holiday models, including holiday/reindeer.glb, are static (no animation). Cabin pieces (cabin_wall*, cabin_roof*, cabin_corner*, cabin_doorway*, cabin_window*) are modular 1 x 1 units to be snapped to a grid.

## vfx/ (256x256 RGBA PNG, white-on-transparent, resized from 512; tint via SpriteMaterial/PointsMaterial colour)

- vfx/.gitkeep | .git | 256x256
- vfx/circle_01.png | soft glow circle | 256x256
- vfx/circle_05.png | ring glow | 256x256
- vfx/dirt_01.png | dirt/dust puff | 256x256
- vfx/flare_01.png | lens flare | 256x256
- vfx/light_01.png | light rays burst | 256x256
- vfx/magic_01.png | magic swirl burst | 256x256
- vfx/magic_03.png | magic glow | 256x256
- vfx/smoke_01.png | soft smoke puff | 256x256
- vfx/smoke_05.png | wispy smoke | 256x256
- vfx/smoke_08.png | dense smoke cloud | 256x256
- vfx/spark_01.png | sparks burst | 256x256
- vfx/star_01.png | sparkle star | 256x256
- vfx/star_04.png | soft star | 256x256
- vfx/twirl_01.png | twirl swirl | 256x256

## audio/sfx/ (OGG, Kenney interface-sounds / impact-sounds / rpg-audio; variant numbers = alternative takes)

- audio/sfx/footstep_carpet_000.ogg | footstep on carpet | 0.14s
- audio/sfx/footstep_concrete_000.ogg | footstep on concrete | 0.11s
- audio/sfx/footstep_snow_000.ogg | footstep on snow | 0.37s
- audio/sfx/footstep_snow_001.ogg | footstep on snow | 0.37s
- audio/sfx/footstep_snow_002.ogg | footstep on snow | 0.37s
- audio/sfx/footstep_snow_003.ogg | footstep on snow | 0.37s
- audio/sfx/footstep_wood_000.ogg | footstep on wood | 0.25s
- audio/sfx/footstep_wood_001.ogg | footstep on wood | 0.25s
- audio/sfx/footstep_wood_002.ogg | footstep on wood | 0.25s
- audio/sfx/impact_bell_heavy_000.ogg | heavy bell clang | 1.48s
- audio/sfx/impact_generic_light_000.ogg | generic light hit | 0.14s
- audio/sfx/impact_glass_light_000.ogg | glass tink | 0.21s
- audio/sfx/impact_metal_light_000.ogg | metal clink | 0.35s
- audio/sfx/impact_punch_heavy_000.ogg | punch hit heavy | 0.65s
- audio/sfx/impact_punch_medium_000.ogg | punch hit medium | 0.43s
- audio/sfx/impact_soft_heavy_000.ogg | heavy soft thud | 0.51s
- audio/sfx/impact_soft_medium_000.ogg | soft thud (snow-like) | 0.12s
- audio/sfx/impact_wood_light_000.ogg | light wood knock | 0.27s
- audio/sfx/impact_wood_medium_000.ogg | wood thump | 0.33s
- audio/sfx/rpg_book_close.ogg | book close | 0.23s
- audio/sfx/rpg_book_flip1.ogg | page flip | 0.77s
- audio/sfx/rpg_book_open.ogg | book open | 0.15s
- audio/sfx/rpg_cloth1.ogg | cloth rustle | 0.66s
- audio/sfx/rpg_cloth3.ogg | cloth rustle | 0.48s
- audio/sfx/rpg_cloth_belt.ogg | cloth/belt rustle | 0.72s
- audio/sfx/rpg_creak1.ogg | wood creak | 0.66s
- audio/sfx/rpg_creak2.ogg | wood creak | 0.83s
- audio/sfx/rpg_door_close_1.ogg | door close | 0.68s
- audio/sfx/rpg_door_open_1.ogg | door open | 0.92s
- audio/sfx/rpg_drop_leather.ogg | leather bag drop | 0.42s
- audio/sfx/rpg_handle_coins.ogg | coins jingle | 0.85s
- audio/sfx/rpg_handle_coins2.ogg | coins jingle | 0.34s
- audio/sfx/rpg_handle_small_leather.ogg | small leather pouch | 0.34s
- audio/sfx/rpg_metal_click.ogg | metal click | 0.45s
- audio/sfx/rpg_metal_latch.ogg | metal latch | 0.26s
- audio/sfx/ui_back_001.ogg | UI back/cancel | 0.06s
- audio/sfx/ui_click_001.ogg | UI button click | 0.10s
- audio/sfx/ui_click_003.ogg | UI button click | 0.01s
- audio/sfx/ui_close_001.ogg | UI panel close | 0.15s
- audio/sfx/ui_confirmation_001.ogg | UI confirm chime | 0.29s
- audio/sfx/ui_confirmation_002.ogg | UI confirm chime | 0.54s
- audio/sfx/ui_error_001.ogg | UI error buzz | 0.16s
- audio/sfx/ui_error_004.ogg | UI error buzz | 0.10s
- audio/sfx/ui_open_001.ogg | UI panel open | 0.15s
- audio/sfx/ui_question_001.ogg | UI question prompt | 0.49s
- audio/sfx/ui_select_001.ogg | UI select blip | 0.04s
- audio/sfx/ui_select_003.ogg | UI select blip | 0.38s
- audio/sfx/ui_switch_001.ogg | UI switch | 0.62s
- audio/sfx/ui_tick_001.ogg | UI soft tick | 0.02s
- audio/sfx/ui_toggle_001.ogg | UI toggle | 0.14s

## audio/music/ (OGG)

Mood labels below are inferred from titles/BPM, NOT auditioned. Please listen once and reassign. All loops were re-encoded to Vorbis q2 (~96-128 kbps) from OpenGameArt CC0 sources.

- audio/music/jingle_hit15.ogg | hit stinger -> alert / lose | 1.16s
- audio/music/jingle_nes00.ogg | 8-bit stinger -> level complete | 1.76s
- audio/music/jingle_pizzi07.ogg | pizzicato stinger -> sneaky / delivery | 1.32s
- audio/music/jingle_sax07.ogg | sax stinger -> lose / caught (try) | 1.74s
- audio/music/jingle_steel01.ogg | steel-drum stinger -> win | 1.38s
- audio/music/jingle_steel07.ogg | steel-drum stinger (longest) -> delivery/win | 1.55s
- audio/music/music_chase_snow_stage.ogg | fast (162 bpm) -> CHASE alt | 62.22s
- audio/music/music_chase_super_santa.ogg | upbeat fast (170 bpm) -> CHASE | 114.35s
- audio/music/music_cold_hands.ogg | cold tense ambient -> tension / stealth | 96.00s
- audio/music/music_every_xmas.ogg | christmas song (long, 4.7 min) -> alt village / credits | 284.98s
- audio/music/music_snowing_time.ogg | gentle snowy ambient -> ambient / menu | 64.62s
- audio/music/music_title_snow_globe.ogg | music-box snow globe theme -> TITLE/MENU | 69.77s
- audio/music/music_village_christmas_synths.ogg | cozy happy christmas synth loop -> VILLAGE (R1) | 84.00s
- audio/music/music_village_of_snow.ogg | calm snow village -> alt village / title | 128.00s

## Total size

`du -sh public/assets` -> 18M

## Role characters (A2, generated by `tools/recolor-atlas.mjs`)
`models/characters/roles/role_<id>.glb` for santa, tax_agent, elite_agent, youtuber_kid, camera_dad, aunty, kid_sleeping, parent, grandpa, elf (~140–160 KB each). Same skeleton, clips and meshes as their source `character_*.glb`; own embedded 512×512 `colormap` atlas with clothing/hair UVs remapped to dedicated strips. Material: `colormap`.
