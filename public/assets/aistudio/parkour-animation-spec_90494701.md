# PARKOUR ANIMATION + MECHANICS SPEC (from the Unreal Engine Parkour System v2.2.0 reference video)

Source: a 36-second third-person test-level video with a mannequin. Everything below is read from still frames, so the timings are estimates. Use the video for how each move FEELS, not as an asset. Keep our own character (Elias), our PS2 look, and no dithering.

**EXCLUDED: no wall running.** Do not build running along walls, wall-run leaps, or tic-tac wall kicks. The video shows a few (about 11 to 13 s and 17 to 19 s). Skip those. The "wall pop" in section 9 is optional and OFF by default.

## HOW TO USE THIS FILE
- Build each move as a state in the movement system, with a trigger, the animation beats below, and the camera notes. Reuse the existing states where they exist (vault, mantle, hang, shimmy, roll, jump, land) and upgrade them to match.
- The character is seen in third person in cutscenes, the menu and Director Mode, and in first person during play (arms and legs visible). Every move needs both: full-body keyframes for the rig, and the first-person arm and camera behavior.
- Hands and feet must touch real surfaces: use the IK that already exists (hang, mantle, vault) for contact points; the clips supply the body motion.

## 1. SPRINT / RUN (video 0.4 to 1.5 s, 3.6 to 5 s)
- Strong forward lean (about 15 to 20 degrees at full sprint), head level, eyes forward.
- Long strides, arms bent about 90 degrees and pumping opposite to the legs, hands loose, elbows close.
- Acceleration: 3 to 4 quick steps leaning more, then settle. Stopping: lean back, 2 short skid steps, arms out for balance.
- Turning at speed: body leans into the turn, outside arm swings wider.
- First person: low head bob, slight camera roll with steps, hands barely visible at the bottom of the frame.

## 2. JUMP AND LAND (video 1.8 to 2.3 s, 4.5 s)
- Take-off: last step long, the planted foot pushes, the knee of the other leg drives up, arms swing up and forward.
- Air: body stretched, one arm higher, legs split in a running-jump pose. For short jumps, tuck the knees a little.
- Landing: light landing (bent knees, arms forward, 0.2 s recovery, speed kept). Hard landing (deep crouch, one hand touches the ground, 0.5 s recovery). Keep the existing drop rules (1.6 m, 3.1 m, 4.5 m).

## 3. DIVE ROLL / FORWARD ROLL (video 5.4 to 5.5 s, 6.5 s)
- Used to absorb a high landing (existing roll tap rules) and as a fast dive over a low obstacle.
- Beats: lean forward in the air with head tucked and arms reaching down and ahead; hands touch down first; rounded back (shoulder to opposite hip) rolls along the ground; the legs pass over; come up onto the feet already running.
- Duration about 0.5 to 0.6 s; most of the speed is kept (about 70 percent).
- First person: the camera pitches down, rotates one full turn over about 0.5 s with the horizon visible, and ends level. Add a small thump and dust.

## 4. VAULTS (video 6.0 to 8.0 s; replace the single vault with three)
- **Speed vault (default, waist-high obstacle, running):** one hand plants on the top surface, the legs swing to the side together and over, the body clears the obstacle, land running. About 0.5 to 0.6 s.
- **Lazy vault (waist-to-chest high, medium speed):** both hands on top, the hips turn sideways, one leg then the other clears, a short slide over the surface. About 0.7 s.
- **Kong / precision vault (low and wide obstacle or a gap, sprinting):** a forward dive with both hands planted, the knees tucked between the arms, push off, land on the feet, a small roll if the speed is high. About 0.7 s.
- Selection: pick by speed and obstacle height. Hands plant on the surface using IK; the exit speed is kept.
- First person: the hand slams the top edge, the camera dips, and the camera rolls toward the swing side.

## 5. LEDGE CATCH FROM A JUMP (video 2.3 to 3.2 s, 13.5 to 14 s, 19 to 20 s)
- In the air the arms reach up and slightly apart, the feet come up to the wall; both hands grab the lip (one a fraction of a second before the other); the body swings in and the toes brace on the wall.
- The impact: small camera dip and a 0.15 s sway.
- Two hang variants:
  - **Brace hang (feet on the wall):** knees bent, feet flat on the wall, less stamina drain.
  - **Free hang (no wall under the feet):** legs dangling, a slight swing; stamina drains faster.
- Arms nearly straight overhead (the elbow bend is under 25 degrees), fingers curled over the lip.

## 6. HANG, SHIMMY AND HOP (video 13.5 to 15.5 s)
- **Shimmy:** hand-over-hand, one hand moves along the lip then the other, the body shifts toward the moving hand, legs follow. Keep 0.75 m/s.
- **Ledge hop (new):** from a hang, jump sideways or up to another ledge or bar with arms reaching out and catch it with both hands. Allowed range: up to about 2.5 m sideways and 1.2 m up. A short wind-up (swing back 0.15 s), then the jump.
- **Drop to hang (new):** from the top of a ledge, press crouch at the edge and lower yourself into a hang with the hands first, then the body.
- **Bar swing (optional):** on a horizontal bar the body can swing forward and back; a swing launches a jump with extra range.

## 7. MANTLE / CLIMB UP (video 3.0 to 3.8 s, 20.5 to 21.5 s)
- From a hang: pull the body up with both arms until the chest passes the lip; kick one knee up onto the ledge; push the hands down; rise to stand.
- Two speeds: **fast mantle** (running into a ledge at speed, one fluid 0.7 s motion) and **slow climb-up** (from a hang, 1.0 to 1.3 s, with a visible effort pause).
- First person: the hands stay planted on the lip, the camera rises and tilts up, the arms push down, then the camera levels.

## 8. LEDGE TO TOP, CROUCH AT THE TOP (video 20.8 to 21.4 s)
- After a climb-up or a precision landing on a small ledge, a short crouch for balance (0.3 s) before standing.

## 9. OPTIONAL, OFF BY DEFAULT: WALL POP (video 1.5 to 3 s)
- Running into a tall wall, plant one foot on the wall for one step and grab the lip. This is not a wall run: one step only. Keep it disabled until the other moves feel right. Ask me before enabling it.

## 10. HOW IT FITS OUR GAME
- Keep: roll tap rules, injury, splat, ledge hang stamina, the 60-bone Elias rig.
- Add the new states: `diveRoll`, `speedVault`, `lazyVault`, `kongVault`, `ledgeCatch`, `braceHang`, `ledgeHop`, `dropToHang`, `barSwing` (optional).
- Each state needs: trigger conditions, an entry and exit speed rule, an animation clip with keyframes, a first-person camera behavior, sound cues (breath, hand slap, scrape), and a test.
- All clips must be saved as editable keyframe files so I can adjust them in Director Mode.
- No wall running, ever, unless I say so.
