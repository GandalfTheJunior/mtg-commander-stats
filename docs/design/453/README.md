# Stone wall surface audit for #453

This is the Phase 1 baseline and proposed sheet grouping. The evidence comes
from the application at `f8d7889a6b1ea188ed6b9be499276a3dc2926b5d`, the head
of `main` when the audit began. The proposal follows the existing
[ParchmentSheet guidelines](../../product/visual-design-guidelines.md#page-heading-sheets).
The product owner approves the grouping before the UI migration.

## Method and coverage

Playwright 1.64.1 drove headless Chromium 154 at 320 × 844, 375 × 844 and
1280 × 900 CSS pixels, using synthetic API fixtures and reduced motion. The
application was served from the successful `npm run build` output. The audit
completed 62 scenarios at each width, yielding 186 scenario and viewport
combinations. The mobile cases used
touch emulation and also received keyboard input during the focus pass. The
audit confirmed the stone marker after rendering and examined visible text
nodes, controls, icons, and keyboard focus indicators. The focus pass used Tab navigation and targeted
focus checks with keyboard modality.
It checked computed paint and the owning surface, including parchment painted
by a pseudo-element. It recorded self-painted controls separately when their
focus outline could extend onto the wall. A manual pass visually checked the
findings against browser captures and matched them to components and state
branches in the source.

The app header and navigation are on felt. The skip link and development phone
QR control are outside the audit. Screen-reader-only status announcements in
Statistics were excluded because they have no visible paint. The screenshots
show the production bundle. On phone full-page captures the fixed felt
navigation may cross the capture at the viewport boundary.

| Screen | States exercised at all three widths |
| --- | --- |
| Playgroups | Populated, zero groups, explicit-list loading, default-entry loading on `/`, list error and retry |
| Group shell | Initial access check, group load error and retry. The shell serves all group tabs |
| Overview | Populated as owner and member, empty, loading, both reads failing, games-only failure, statistics-only failure, joined notice, ownership offer, ownership outcome notice |
| Games | Populated, empty, initial history loading and failure, additional-page loading and failure with existing rows, access recheck loading and failure |
| Members | Owner and member lists, filter without quick profiles, search without matches, ownership-offer read failure, leave failure, owner pending offer and administrator recipient offer. Initial loading and group-read failure were exercised on the Members route through the shared group shell |
| Statistics landing | Populated, empty, loading, error and retry |
| Statistics chooser | Categories collapsed and expanded. The chooser itself has no data request |
| Four Statistics reports | Populated, empty, loading, initial failure and a failed background player-count read after the selected data had rendered. The latter uses the same error alert. The players report was also opened from Overview to check its alternate return label |

## Inventory and grouping proposal

Paths below use `/playgroups/:groupId` for the group root. Links show the
375px and 1280px baselines for representative states. The text of links and
controls is the currently displayed application copy.

### Playgroups

| State and source | Directly on the wall | Proposed sheet | Evidence |
| --- | --- | --- | --- |
| Explicit list loading, [GroupManager](../../../frontend/src/features/groups/GroupManager.tsx) | **Playgroups werden geladen…** | Append the status inside the existing **Meine Playgroups** sheet, below its heading row | [375](screens/playgroups-loading-375.webp) · [1280](screens/playgroups-loading-1280.webp) |
| Default-entry loading on `/`, same component | **Playgroups werden geladen…** | One small status sheet. This branch has no heading row | [375](screens/playgroups-default-loading-375.webp) · [1280](screens/playgroups-default-loading-1280.webp) |
| Empty list, same component | **Du bist noch keiner Playgroup beigetreten. Erstelle eine eigene Playgroup oder öffne einen Einladungslink.** | Append the message inside the existing **Meine Playgroups** sheet, below its heading row | [375](screens/playgroups-empty-375.webp) · [1280](screens/playgroups-empty-1280.webp) |
| List load failure, same component | Error guidance beginning **Playgroups konnten nicht geladen werden.** and **Playgroups aktualisieren**, including keyboard focus | One recovery sheet under the header. Keep the existing detailed alert in its current reading position between guidance and retry, with its own styling | [375](screens/playgroups-error-375.webp) · [1280](screens/playgroups-error-1280.webp) |

The populated list cards, their chevrons and record-game actions already have
parchment. The create form and its validation are in a dialog.

### Group shell and Overview

| Route and state | Directly on the wall | Proposed sheet | Evidence |
| --- | --- | --- | --- |
| Any group route, shell access failure, [GroupPage](../../../frontend/src/features/groups/GroupPage.tsx) | **Gruppe erneut laden**, including keyboard focus | One recovery strip below the existing access alert | [375](screens/group-error-375.webp) · [1280](screens/group-error-1280.webp) |
| Group root, all Overview content states, [GroupOverview](../../../frontend/src/features/groups/GroupOverview.tsx) | **Statistik im Fokus** | One heading sheet immediately above the spotlight bronze plate | [375](screens/overview-populated-375.webp) · [1280](screens/overview-populated-1280.webp) |
| Group root, all Overview content states, same component | **Letzte Spiele**, **Alle Spiele anzeigen** and its keyboard focus. **Letzte Spiele werden geladen…** while loading | One recent-games sheet with the heading and link on the same row, and loading status below it on the same sheet | [375](screens/overview-loading-375-detail.webp) · [1280](screens/overview-loading-1280.webp) |
| Group root, full or either partial read failure, same component | **Übersicht erneut laden**, including keyboard focus | One recovery strip below both sections because the action retries both reads | [375](screens/overview-games-error-375.webp) · [1280](screens/overview-statistics-error-1280.webp) |

The access-check text is already on the main group heading sheet. The
spotlight and all its loading, empty and error copy sit on bronze. Recent-game
cards and their empty and error surfaces are already painted. The joined
notice uses an alert, the ownership offer uses a raised panel, and the
ownership outcome uses the parchment notice.
[Joined](screens/overview-joined-375.webp) ·
[Ownership offer](screens/overview-transfer-recipient-375.webp) ·
[Ownership outcome](screens/overview-transfer-outcome-375.webp)

### Games

All rows are on `/playgroups/:groupId/games` and originate in
[GameManager](../../../frontend/src/features/games/GameManager.tsx).

| State | Directly on the wall | Proposed sheet | Evidence |
| --- | --- | --- | --- |
| All Games content states | Focus on the Games tabpanel. **Spiel erfassen** paints its own button face, and the keyboard outline paints beyond it onto the wall | Put the record action on a short sheet at the top of the panel. Keep the panel's tab stop and draw its focus indicator inside this sheet. The record action keeps its own focus indicator. The post-save card remains between this action and the history heading | [Panel focus at 375](screens/games-populated-375-focus-panel.webp) · [Button focus at 1280](screens/games-populated-1280-focus-record.webp) |
| All history states, including empty, initial loading and failure | **Spielehistorie**, **Tamiyo hat noch keine Aufzeichnungen angefertigt…**, **Spielehistorie wird geladen…**, **Refresh games** and its focus | One history heading sheet. The empty message, initial status or retry shares it when present. Keep the existing error alert in its reading position before the retry and preserve its styling | [Empty at 375](screens/games-empty-375.webp) · [Loading at 1280](screens/games-loading-1280.webp) · [Error at 375](screens/games-error-375.webp) |
| Additional-page loading or final populated page | **Weitere Spiele werden geladen…** or **Du hast das Ende der Bibliothek erreicht.** | One history footer sheet after the cards for whichever status is present | [375](screens/games-more-loading-375.webp) · [1280](screens/games-populated-1280.webp) |
| Access recheck after retry | **Checking group access…**, or **Refresh group access** and its keyboard focus after the access failure alert | One access recovery strip in the existing position below the history panel. The separate access alert keeps its surface and precedes its retry | [Checking at 375](screens/games-access-check-375.webp) · [Failure at 1280](screens/games-access-error-1280.webp) |

The additional-page error and its retry already share an alert.
[375](screens/games-more-error-375.webp)

### Members

| Route and state | Directly on the wall | Proposed sheet | Evidence |
| --- | --- | --- | --- |
| `/playgroups/:groupId/members`, no matching names or no quick profiles, [MembersDirectory](../../../frontend/src/features/groups/MembersDirectory.tsx) | **Keine Mitglieder gefunden**, the searched-term explanation and **Suche zurücksetzen**. For the quick-profile filter, **Keine Schnellprofile vorhanden**, its explanation and **Alle Mitglieder anzeigen**. Both recovery actions have keyboard focus on the wall | One empty-directory sheet in place of the list. Each title, explanation and action stays together, below the existing search and transfer surfaces | [Search at 375](screens/members-empty-search-375-detail.webp) · [Quick profiles at 1280](screens/members-empty-filter-1280.webp) |
| Same route, member or admin, [GroupPage](../../../frontend/src/features/groups/GroupPage.tsx) | **Playgroup verlassen** and its keyboard focus | One footer sheet below the directory, where the action already appears | [375](screens/members-member-375-focus-leave.webp) · [1280](screens/members-member-1280-focus-leave.webp) |

The filters, sticky search, roster rows, pending owner offer and admin
recipient offer already have surfaces. The ownership stale warning and its
retry share an alert. The leave failure uses the app's parchment notice.
[Owner pending](screens/members-transfer-owner-375.webp) ·
[Admin offer](screens/members-transfer-recipient-375.webp) ·
[Stale warning](screens/members-refresh-error-375.webp) ·
[Leave failure](screens/members-action-error-375.webp)

### Statistics

| Route and state | Directly on the wall | Proposed sheet | Evidence |
| --- | --- | --- | --- |
| `/statistics` under the group root, [StatisticsLanding](../../../frontend/src/features/statistics/StatisticsLanding.tsx) | None in the audited states. The heading and chooser action have a sheet, the teasers have bronze, and retry is inside the alert | Keep the current surfaces | [Populated at 375](screens/statistics-populated-375.webp) · [Error at 1280](screens/statistics-error-1280.webp) |
| `/statistics/reports`, both chooser states, [StatisticsChooser](../../../frontend/src/features/statistics/StatisticsChooser.tsx) and [BackLink](../../../frontend/src/features/statistics/StatisticsParts.tsx) | **‹ Zurück zu Statistiken**, its focus and **Alle Statistiken** | One sheet for the back link and title. Keep the category toggles and links on bronze | [375](screens/chooser-collapsed-375-focus-back.webp) · [1280](screens/chooser-expanded-1280.webp) |
| `/statistics/reports/{players,decks,starting-seats,mana-colors}`, all report states, [StatisticsReportPage](../../../frontend/src/features/statistics/StatisticsReportPage.tsx) and [PlayerCountControl](../../../frontend/src/features/statistics/StatisticsParts.tsx) | Back link and chevron, keyboard focus, report title, subtitle and **Spielerzahl** legend. The radio options already sit within a filled tray | One report heading sheet for the back link, title, subtitle and complete player-count field, using parchment ink for the radio group | [Players at 375](screens/players-populated-375.webp) · [Decks at 1280](screens/decks-populated-1280.webp) · [Alternate Back at 375](screens/players-from-overview-375.webp) |
| Players and Decks reports at 320px and 375px in every report state, [SortControls](../../../frontend/src/features/statistics/StatisticsReportPage.tsx) | **Sortieren nach**, **Reihenfolge** and the exterior focus indicators of both selects. The select faces paint their own backgrounds | One mobile sort row on a sheet immediately after the feedback slot. This retains the current error-state keyboard order, with retry before the selects. The desktop sort actions stay on the bronze tables | [Players sort focus at 375](screens/players-error-375-focus-sort-column.webp) · [Decks at 375](screens/decks-populated-375.webp) |
| Starting Seats and Mana Colors reports in every report state, [Note](../../../frontend/src/features/statistics/StatisticsReportPage.tsx) | **Nur Tischgrößen mit aufgezeichneten Startplätzen** and **Mehrfarbige Decks zählen je enthaltener Farbe. Spiele = Farbauftritte, nicht eindeutige Partien.** | Put each note below the player-count filter on its report heading sheet. The note moves above any load-error alert, with the keyboard order unchanged | [Starting Seats at 375](screens/starting-seats-populated-375.webp) · [Mana Colors at 1280](screens/mana-colors-populated-1280.webp) |

Report skeletons, empty states and result rows are on bronze. Initial and
background-read failure messages and their retry use the same alert. The glyph
in the statistics Back action is a text span. No additional free-standing SVG
or image icon was found in the proposed groups.

## Decision requested

Approve the grouping above for Phase 2, especially the separate Games record
and history sheets, the overview-wide recovery strip, and the separate mobile
sort sheet on the two affected reports. Use the existing flat `ParchmentSheet`
and `parchmentTheme` ink for each approved group.
