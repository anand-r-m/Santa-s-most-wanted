#!/usr/bin/env bash
# Builds the shipped audio formats from the OGG sources in public/assets/audio:
#   - sfx/sprite.{ogg,mp3} + src/data/sfxSprite.json (the id -> [ms, ms] map, bundled): every short Kenney SFX packed into ONE Howler sprite (one request, pre-decoded)
#   - music/*.mp3                            : an mp3 twin of every music loop (iPhone Safari < 18.4 cannot play Ogg)
# Re-run after adding/removing a file in audio/sfx or audio/music. Needs ffmpeg + ffprobe.
set -euo pipefail
cd "$(dirname "$0")/../public/assets/audio"
GAP=0.12
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT

# ---- music twins (80 kbps joint stereo) ----
for f in music/*.ogg; do
  out="${f%.ogg}.mp3"
  [ "$out" -nt "$f" ] || ffmpeg -loglevel error -y -i "$f" -codec:a libmp3lame -b:a 80k -ar 44100 "$out"
done

# ---- sfx sprite ----
list="$work/list.txt"; : > "$list"
json="$work/sprite.json"; echo '{' > "$json"
ffmpeg -loglevel error -y -f lavfi -i "anullsrc=r=44100:cl=stereo" -t "$GAP" "$work/gap.wav"
pos=0; first=1
for f in $(ls sfx/*.ogg | grep -v '^sfx/sprite' | sort); do
  id=$(basename "$f" .ogg)
  ffmpeg -loglevel error -y -i "$f" -ar 44100 -ac 2 "$work/$id.wav"
  dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$work/$id.wav")
  ms=$(awk -v p="$pos" 'BEGIN{printf "%d", p*1000}'); dms=$(awk -v d="$dur" 'BEGIN{printf "%d", d*1000+0.5}')
  [ $first = 1 ] || echo ',' >> "$json"; first=0
  printf '  "%s": [%s, %s]' "$id" "$ms" "$dms" >> "$json"
  echo "file '$work/$id.wav'" >> "$list"; echo "file '$work/gap.wav'" >> "$list"
  pos=$(awk -v p="$pos" -v d="$dur" -v g="$GAP" 'BEGIN{print p+d+g}')
done
printf '\n}\n' >> "$json"
ffmpeg -loglevel error -y -f concat -safe 0 -i "$list" -c:a pcm_s16le "$work/all.wav"
ffmpeg -loglevel error -y -i "$work/all.wav" -c:a libvorbis -q:a 3 sfx/sprite.ogg
ffmpeg -loglevel error -y -i "$work/all.wav" -codec:a libmp3lame -b:a 96k sfx/sprite.mp3
cp "$json" ../../../src/data/sfxSprite.json
du -sh sfx music
