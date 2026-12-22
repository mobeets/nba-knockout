# Knockout

A two-ball basketball game for **2–6 players** on the same Wi-Fi, with shared Practice for 1–6 players. Each player uses their own browser. The computer running the game can host with no browser open.

## Run it

1. Extract the ZIP on the host computer. The host needs **Node.js 18 or later**. All game code and artwork are bundled.
2. On Windows, double-click **Start-Knockout.cmd**. On macOS or Linux, open a terminal in the folder containing `server.js` and run `node server.js`. There are no packages to install.
3. On each phone, tablet, or computer, open the printed LAN address (for example `http://192.168.1.25:3220`). Enter a name and join the lineup. If several addresses appear, choose the IPv4 address of the host’s Wi-Fi or Ethernet connection.
4. The first online player is the captain. They can start **Practice** with any number of seated players. Everyone starts with a ball and can dribble immediately. With two or more online players, the last **Ready** tap starts the game automatically. Choose one of six available NBA players and your own **Power difficulty**. Each pick is exclusive until its owner switches athletes or leaves. Your nickname identifies your wins. From widest to narrowest, the power windows are Rookie (4.5×), Easy (3×), Standard (2×, default), Hard (1×), and Expert (0.5×) relative to Hard. The server shuffles the shooting order for each multiplayer game, including rematches. Roster picks and difficulty carry over into rematches. Anyone who joins Practice gets their own ball. With two or more players, a **Ready** button appears on the court. Everyone can keep shooting until the last player is ready. During a live round, new arrivals can claim an available athlete in the lobby for the next game. Spectate opens the court with or without a seat. Use Menu → Back to lobby to return. Once the round ends, every online player in the lineup, including new arrivals, must tap Ready.

Leave the host awake and its terminal open. Ctrl+C stops the server. If Windows prompts for network access, select the private network used for play. If a phone cannot connect, check the LAN address and use a network that allows devices to reach one another. To change the port, set the `PORT` environment variable before starting the server. Default: 3220.

## Hosting on Fly.io from a Mac

The Fly deployment is a separate public court. Local play still uses the usual launcher or `npm start` and saves wins in the game folder. The public court starts with its own leaderboard and browser upgrades.

Install the Fly CLI with `brew install flyctl` and sign in with `fly auth login`. Without Homebrew, use the [macOS installer](https://fly.io/docs/flyctl/install/). Open Terminal in the extracted folder containing `fly.toml`. Choose an unused app name and run:

```sh
APP=my-knockout-court
fly apps create "$APP"
fly volumes create knockout_data --app "$APP" --region iad --size 1
fly deploy --app "$APP" --ha=false --remote-only
fly status --app "$APP"
open "https://${APP}.fly.dev"
```

Use one Machine because the active court lives in a single Node process. The configuration uses Ashburn, Virginia (`iad`), port 3220, and a 1 GB volume for wins. To use another region, change both `primary_region` in `fly.toml` and the volume creation command. Anyone with the public URL can join an open seat. The Machine can stop when idle and wake on the next visit. Fly resources may incur charges.

For updates, set `APP` to the same app name in your terminal and repeat only the deploy command from the updated folder, between games. The volume preserves wins across deploys. Run `fly logs --app "$APP"` for startup errors.

## First update from a version without browser saves

If the old host is still running and players have points or upgrades to keep, leave them seated. From the **newly extracted folder** on the host, run `node import-live-progress.js` **before stopping the old server**. Use the same `PORT` setting if you changed it. After capture, stop the old host, start this version, and refresh each device. Rejoin with the same names to transfer the captured balances and levels to each browser. Later updates use the browser saves automatically.

## Starting profiles

The player picker shows NBA-listed heights. The game groups the artwork into three heights. Jordan, Dončić and Tatum are small (42 px), Durant and Flagg are medium (47 px), and Wembanyama is large (52 px), measured from the foot anchor to the top of the head. Height is visual. The picker shows continuous stat bars. The solid button-colored fill shows the athlete’s base, light-edged segments show your saved adjustments, and the white tick marks the current value. In Upgrades, stripes preview the next point. The percentages below are the exact gameplay values. A larger range gives you more room for error. Dunk power controls the dunk’s yellow window. Movement speed applies to running and dribbling. Purchased upgrades build on the selected athlete’s starting values and stay with your seat when you switch athletes.

| NBA player | Jersey | Aim range | Shot power range | Dunk power | Movement speed |
| --- | --- | ---: | ---: | ---: | ---: |
| Kevin Durant | Rockets #7 | 120% | 105% | 90% | 85% |
| Luka Dončić | Lakers #77 | 105% | 125% | 80% | 90% |
| Victor Wembanyama | Spurs #1 | 90% | 95% | 125% | 90% |
| Jayson Tatum | Celtics #0 | 105% | 105% | 90% | 100% |
| Michael Jordan | Bulls #23 | 95% | 80% | 110% | 115% |
| Cooper Flagg | Mavericks #32 | 90% | 95% | 95% | 120% |

## Editing the player art

The two transparent PNGs in `public/` each measure 200 × 64 pixels. Set the editor grid to 40 × 64 and use a hard-edged pencil. Count coordinates from the top left of each cell.

- **player-body.png** contains one shared body. Columns are standing, stride A, stride B, holding the ball, and shot follow-through. Face right with the feet anchored at (20, 55). Keep the head aligned across poses so all five use the same hair overlay. For moving shots the game uses rows 45–63 from a stride frame.
- **player-hair.png** contains four hairstyles (short, swept, tall, fringe) followed by one beard. Each cell has the same origin as a body pose. To edit a style, place a standing body in a temporary layer underneath it, then hide that layer before export. A bald player skips the hair layer. The beard can be switched on independently.

Use the following exact swatches for automatic recoloring. Other colors retain their painted values. The renderer adds the jersey number, ball, crown and shadow.

| Paint | Hex | Game color |
| --- | --- | --- |
| Skin | `#A8694B` | Player skin |
| Skin shadow | `#744533` | Player skin shadow |
| Jersey | `#D83343` | Team primary |
| Jersey highlight | `#E36D78` | Lightened team primary |
| Jersey trim | `#171923` | Team secondary |
| Hair and beard | `#704D37` | Player hair |

The player profiles in `public/court.js` assign the hairstyle, beard, colors and height tier. Save your edited PNGs over their names in `public/`, restart the host and refresh the browser.

## Editing the lobby and jumbotron

Edit `public/lobby.png` at **640 × 156 px** for the rafters, bleachers, benches and sideline floor. Fans are drawn over this image in seven rows at 12 px intervals in the upper 80 px. The players and their controls are separate. The scorer’s table starts at y = 81, the hardwood at y = 102 and the sideline is at y = 115. Use `#2E37B2` for team primary and `#AF2B3B` for team secondary.

Edit `public/jumbotron.png` at **176 × 48 px** for the whole hanging sign, including its cables and lettering. It is centered at the top of the lobby at (232, 0), over the crowd. Keep unused pixels transparent. Both accent stripes (`#6ACDC4` and `#ED8E4C`) take the home team's primary color. Other colors stay as painted. Save the PNGs, restart the host and refresh the browsers.

## Editing the in-game court

Edit `public/court.png` at its native **600 × 440 pixels**. It contains the floor, painted lines, logo, borders and background behind the crowd. The game adds the fans, home-court text, hoop, players and balls.

Coordinates start at the upper left. The painted rectangle runs from (24, 37) to (576, 405). The free-throw line is at y = 224. The three-point line has its center near (300, 57), radius 275, with straight sides near x = 54 and 546. The rim appears at (300, 56), above its ground position (300, 78). Keep markings at these locations to match the game rules.

Use a pencil or eyedropper with exact colors for team paint. The lane teal `#358B92`, center-circle brown `#C08356` and accent brown `#C87D50` become team primary. The bolt cream `#F6DFAE` becomes team secondary. The three blue border shades become team border, and the existing lane pinstripes and dashed arc use a mix of team colors. Other colors stay as drawn. Export at original size, restart the server and refresh the browsers.

## Editing the basket

Edit `public/hoop.png` on a 64 × 45 grid. The 128 × 45 transparent sheet has two frames. The left frame contains the whole backboard, rim and net. The right frame contains just the near lip of the rim, in the identical position. The game draws that lip over a made ball as it falls through the net.

Using local coordinates from the top left of each frame, keep the shot target at (32, 31). The board reaches the top of the frame and the net reaches row 44. For a miss in range, the top edge of the ball contacts the board at sprite row 18 (court screen y = 43). Balls that pass beside the board can rebound off the top court wall. Export at the original size, replace the PNG, restart the host and refresh each browser.

## Play

During games the court fills the browser window. **Menu** shows your current status, upgrades, and sound setting. Expand **Players** for the lineup and wins. In Practice, **Back to lobby** takes you back to the sideline with your seat and NBA pick. You can tap **Return to Practice** for a fresh ball or **Ready** for the next game. The captain can end Practice for everyone. **Leave lineup** releases your seat. Rules are available between games. Play continues while the menu is open. Players and spectators hear rim and backboard hits, bouncing balls, and swishes after their first tap or keypress. Use **Sound** to mute your device.

- **Opening shot:** Your feet are set at the free-throw stripe. Tap the court or **Set aim** when the sweeping arrow points at the hoop. Tap again to lock the strength and release. Space also works. The shooting controls sit at the bottom center of the court. The brighter yellow on either meter means a better chance of scoring. Aim shows the best chance achievable at each direction. The power meter and the arrow then show the odds for your locked aim. Uncheck **Show aim and power bars** in Player settings to use the arrows alone. After locking aim, the arrow grows and shrinks along the shot direction. Aim for the brightest part of the guide. The server samples the result once on release and sends the same ball flight to everyone. Each press holds the marker for about 100 ms. The selected aim stays below the power bar until release. Dunks use the same cue with their own timing window.
- **Rebounds:** You can run as soon as you release a shot. Click or tap a court location to run there. Choose another spot to change destination. You can also run with WASD or the arrow keys. Your ball has an outline matching your jersey and a ground ring when loose. Get close when the ball is bouncing low to collect it. You can run or dribble straight through other players. Each player picks up their own ball.
- **Put-backs:** After pickup, court clicks and taps move you with the ball. Use **Set aim** to plant your feet, then tap the court or the shot button to release. Space also controls both shot taps. Both timing windows widen nearer the hoop. Pick up the ball or dribble within the small arc under the hoop to skip aim and go straight to dunk power. The dunk uses power alone to determine the odds. Measured from straight on with centered aim, the three-point arc takes about half power and the farthest corner about 70%. Running without the ball is faster than dribbling.
- **Line rotation:** The front player’s first release unlocks the next shooter, even while the first ball is airborne. If the front player scores, they go to the back, and the other shooter continues their turn. If the trailing shooter scores first, the front player is eliminated, the scorer goes to the back, and the next player in line starts at the stripe. With two players left, a trailing make wins the game. The server resolves shots when they reach the rim.
- **Upgrades:** A knockout earns points according to finishing place. Second earns 1, third earns 2, and everyone below third earns 3. First place earns no placement bonus. Each made three in a Knockout game earns one point, including the winning basket. Practice shots earn no points. The shooter’s position at release determines whether a shot is beyond the arc or the straight corner line. Your upgrade picker opens immediately on elimination. The runner-up can spend points from the results screen after the winner celebration. Open **Upgrades** in the lobby or on the results screen to view your levels and spend saved points. During play, **Menu → Upgrades** shows your levels and lets you spend points once you are out. Use − and + to revise your pending choices. Confirm applies them together. Cancel or closing the picker keeps your points. Dunks have a separate power window centered at half power. Dunk Power adds 15% of the original dunk window per level, while Wider Shot Power applies only to jump shots. Aim speed and Power speed each show one signed adjustment. Use − for slower and + for faster. Zero is normal. Browser saves from older versions convert automatically by subtracting slower purchases from faster purchases. Each point shifts the chosen meter one step. Opposite steps cancel one for one. Above normal, each step adds 15% of base sweep speed. Below normal, each step adds 15% of base sweep time. Normal sweep speed sits at the midpoint of its bar. Window levels add 15% of base width before meter limits, and movement levels add 10% of base running and dribbling speed. Each player’s browser saves their unspent points and purchased levels by leaderboard name as they change. Rejoin with the same name (capitalization is ignored), browser profile, and game address including port after a host restart or update. The lobby remembers the last name, power difficulty, and NBA pick when available. Clearing this site’s browser data removes the local saves.
- **Rematch:** Everyone sees a short trophy celebration for the winner. The first seated player’s team colors both the lobby sideline and the playing court. Once someone wins, their winning team supplies those colors until the next win or server restart. Select **View results** to skip ahead. Eliminated players can watch. Tap **Ready** again for a rematch. The rematch starts on the last Ready tap. Refreshing the same tab restores your seat. A player who loses connection has about 45 seconds to return before the server removes them from the lineup. A disconnected captain’s controls pass to the next online player after about 14 seconds.

The lobby crowd uses the three fan templates in `public/crowd.png`. Use `#F6D59C` for skin, `#EBE282` for hair and `#000000` for shirts. Skin and hair colors are picked independently per fan. Each 12 × 12 row has a waving pose on the left and a resting pose on the right. About 95% of fans support the online players’ current teams in proportion to their wins, split evenly if nobody has a win. The remaining fans pick from all six teams, as does the entire crowd in an empty lobby. About four in five shirts use a primary color and one in five use the team’s secondary color. Players appear in join order on the lobby sideline. Their nameplates show ready status and multiplayer wins. Tap **Ready** on your own nameplate to join the next round. Use **Settings** there to change your NBA player or difficulty, or **Upgrades** beneath it to review and spend points. On a small screen, swipe across a full lineup to see the other players. Each seated player tied for the most wins wears a gold crown on their head once someone has a win. Wins are tracked by player name, ignoring capitalization. Leaving the lineup or losing the seat after a disconnect clears wins, earned points and purchased upgrades. They also reset after more than one hour without play in Practice or Knockout. An idle tab, spectating and lobby settings do not extend the timer. Returning to the lobby from Practice keeps the seat. Existing leaderboard entries receive one migration hour when first updated. Wins are saved in `leaderboard.json` beside `server.js`. Keep that file when updating or moving the game.

The game uses an in-memory Node server, a shared 60 Hz simulation, and a live stream of court updates. Restarting the server clears the lineup.
