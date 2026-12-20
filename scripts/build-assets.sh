#!/usr/bin/env bash
# Copies + optimizes the selected models into public/assets/models. Run from anywhere.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; RAW="$ROOT/third_party/raw"; OUT="$ROOT/public/assets/models"
job() { # pack category names...
  local pack="$1" cat="$2" mode=""; shift 2
  [ "$cat" = characters ] && mode=characters
  local dir; dir="$(find "$RAW/$pack/Models" -maxdepth 1 -type d \( -name 'GLB*' -o -name 'GLTF*' \) | head -1)"
  for n in "$@"; do
    local lower; lower="$(echo "$n" | sed -E 's/([a-z0-9])([A-Z])/\1_\2/g' | tr 'A-Z' 'a-z' | tr '-' '_')"
    [ -f "$dir/$n.glb" ] || { echo "MISSING $pack/$n"; continue; }
    echo "$ROOT/scripts/optimize-models.sh '$dir/$n.glb' '$OUT/$cat/$lower.glb' $mode"
  done
}
{
job mini-characters characters character-male-a character-male-b character-male-c character-male-d character-male-e character-male-f character-male-g character-female-a character-female-b character-female-c character-female-d character-female-e character-female-f character-soldier character-worker character-knight character-raider character-zombie character-robot character-alien
job holiday-kit holiday tree tree-decorated tree-decorated-snow tree-snow-a tree-snow-b tree-snow-c present-a-cube present-a-round present-a-rectangle present-b-cube present-b-round present-b-rectangle snowman snowman-hat candy-cane-red candy-cane-green lights-colored lights-red lights-green lantern lantern-hanging wreath wreath-decorated sled sled-long reindeer nutcracker gingerbread-man gingerbread-woman cabin-fence cabin-wall cabin-wall-low cabin-wall-wreath cabin-corner cabin-corner-logs cabin-corner-bottom cabin-doorway cabin-doorway-center cabin-door-rotate cabin-window-a cabin-window-b cabin-window-large cabin-roof cabin-roof-snow cabin-roof-point cabin-roof-snow-point cabin-roof-corner cabin-roof-snow-corner cabin-roof-chimney cabin-roof-snow-chimney cabin-roof-dormer cabin-wall-roof sock-red sock-green sock-red-cane snow-pile snow-flat snow-flat-large snow-bunker rocks-small rocks-medium rocks-large bench bench-short floor-wood floor-wood-snow floor-stone snowflake-a festivus-pole
job furniture-kit furniture bedSingle bedDouble bedBunk loungeSofa loungeSofaLong loungeSofaCorner loungeChair loungeChairRelax chair chairCushion chairDesk table tableRound tableCoffee tableCloth desk sideTable rugRectangle rugRound rugDoormat lampRoundFloor lampRoundTable lampSquareTable lampWall bookcaseClosed bookcaseOpen bookcaseClosedDoors cabinetTelevision cabinetBed kitchenCabinet kitchenCabinetUpper kitchenFridge kitchenFridgeLarge kitchenStove kitchenSink kitchenBar televisionModern televisionVintage pottedPlant plantSmall1 bathroomSink bathtub toilet shower doorway doorwayFront wall wallWindow wallDoorway wallCorner wallHalf floorFull floorCorner floorHalf pillow coatRack trashcan radio computerScreen laptop books stairs cardboardBoxClosed bear
job city-kit-commercial city building-a building-b building-c building-d building-e building-f building-g building-h building-skyscraper-a building-skyscraper-b low-detail-building-a low-detail-building-b low-detail-building-c low-detail-building-wide-a detail-awning detail-awning-wide detail-parasol-a
job city-kit-suburban city building-type-a building-type-b building-type-c building-type-d building-type-e building-type-f building-type-g building-type-h fence driveway-short path-short planter tree-large tree-small
job city-kit-roads city road-straight road-bend road-crossing road-crossroad road-intersection road-end road-side road-square road-straight-barrier road-sign-stop road-sign-street light-square light-curved traffic-light construction-barrier construction-cone dumpster electricity-pole electricity-wires tile-low sign-highway
job nature-kit nature tree_pineDefaultA tree_pineTallA tree_pineTallB tree_pineRoundA tree_pineSmallA tree_pineSmallB tree_pineGroundA tree_default tree_oak tree_fat tree_small tree_simple tree_palm tree_palmBend tree_palmTall tree_palmShort tree_cone rock_largeA rock_largeB rock_smallA rock_smallB rock_tallA stone_largeA stone_smallA plant_bush plant_bushLarge plant_bushSmall grass grass_large grass_leafs log log_stack stump_old stump_round campfire_logs cliff_rock cliff_stone cliff_top_rock ground_grass ground_pathStraight ground_pathBend platform_grass fence_simple fence_planks fence_gate sign flower_redA flower_yellowA mushroom_red tent_smallOpen canoe statue_column hanging_moss
} > "${JOBS:-/tmp/jobs.txt}"
grep '^MISSING' "${JOBS:-/tmp/jobs.txt}" || true
grep -v '^MISSING' "${JOBS:-/tmp/jobs.txt}" | xargs -d '\n' -P 8 -I{} bash -c '{}'
