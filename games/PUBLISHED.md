# Published games (tested catalog)

These titles are live on the main site and in Cloudflare R2. `published.json` is the canonical machine-readable game registry.

Each game record includes its name, JAR filename, MIDlet class, canvas size, native resolution, file size in bytes, touch support, controls, supported devices, category, publisher, artwork, description, status, and launch behavior.

- `devices: ["mobile", "desktop"]` uses `launchBehavior: "auto-device"` and skips the device picker.
- A single supported device uses `launchBehavior: "device-picker"`; the picker displays only that device.
- Admin-published games are also written to `jarcade_published_catalog_records` in local storage and merged into the main catalog while the API is unavailable.

| Game | JAR | Devices |
| --- | --- | --- |
| Asphalt Nitro | `asphalt_nitro_259440.jar` | Mobile + Desktop |
| N.O.V.A. 3 | `nova_3_261193.jar` | Mobile + Desktop |
| Diamond Rush | `Diamond_Rush.jar` | Desktop only |
| God of War: Betrayal | `god_of_war_betraya_360x640_139543.jar` | Mobile + Desktop |
| Spider-Man | `spider-man_39c2xapj.jar` | Desktop only |
| The Sims 3: World Adventures | `the_sims_3_world_ad_360x640_187781.jar` | Mobile + Desktop |
| Asphalt 6: Adrenaline | `asphalt_6_adrenalin_480x800_260848.jar` | Mobile + Desktop |
| Assassin's Creed | `assassins_creed_258756.jar` | Mobile + Desktop |
| Assassin's Creed Brotherhood | `assassins_creed_br_259290_480x800.jar` | Mobile + Desktop |
| Bounce Tales | `BounceTales.jar` | Mobile + Desktop |
| Gangstar Rio: City of Saints | `gangstar_rio_city_touch_480x800.jar` | Mobile + Desktop |
| High School Hook Ups | `high_school_hook_ups_480x800_touch_258928.jar` | Mobile + Desktop |
| Spider-Man: Ultimate Power | `spider-man_ultimate_480x800_193868.jar` | Mobile + Desktop |
| LEGO Batman: The Mobile Game | `lego_batman_the_mob_480x800_261440.jar` | Mobile + Desktop |
| The Avengers | `the_avengers_touch_480x800_259321.jar` | Mobile + Desktop |
| Thor: The Dark World | `thor_the_dark_world_480x800_touch_192928.jar` | Mobile + Desktop |
| Call of Duty 4 | `call_of_duty_4_mode_352x416_189148.jar` | Desktop only |
| Prince of Persia Classic | `prince_of_persia_cl_320x240_187377.jar` | Desktop only |
| Ultimate Street Football | `ultimate_street_foot_320x240_187329.jar` | Desktop only |
| The Simpsons Arcade | `the_simpsons_arcade_258469.jar` | Mobile + Desktop |
| The Dark Knight Rises | `the_dark_knight_rise_480x800_261191.jar` | Mobile + Desktop |
| Captain America | `captain_america_se_261064.jar` | Mobile + Desktop |
| The Sims 3: Ambitions | `the_sims_3_ambition_480x640_188251.jar` | Mobile + Desktop |
| The Sims 2 (2-for-1 Pack) | `the_sims_2_for_1_pac_255544.jar` | Mobile + Desktop |
| New York Rollercoaster Rush | `New York Rollercoaster Rush.jar` | Mobile + Desktop |
| Castlevania Chinese | `castlevani_HbNyuGxr.jar` | Mobile + Desktop |
| Real Football Manager 2013 | `real_football_manage_260632.jar` | Mobile + Desktop |
| Temple Run 2 (Chinese) | `temple_run_2_china_360x640_191989.jar` | Mobile + Desktop |
| Art of War 2: Global Confederation | `art_of_war_2_global_260793.jar` | Mobile + Desktop |
| Gangstar 3: Miami Vindication | `gangstar_3_miami_vi_260740.jar` | Mobile + Desktop |
| Iron Man 3 | `iron_man_3_258791.jar` | Mobile + Desktop |
| Monsters vs. Aliens | `monsters_vs_aliens_239371.jar` | Desktop only |
| Shrek Forever After | `shrek_forever_after_258802.jar` | Mobile + Desktop |
| The Amazing Spider-Man 2 | `the_amazing_spider-m_261162.jar` | Mobile + Desktop |
| World at Arms | `world_at_arms_wage_480x800_192992.jar` | Mobile + Desktop |
