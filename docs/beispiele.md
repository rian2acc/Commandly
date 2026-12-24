# Befehlsblock – Beispielbefehle zum Testen im Spiel

## Java Edition (20)

1. `/give @s minecraft:diamond_sword 1`
2. `/gamemode creative @s`
3. `/teleport @s 0 64 0`
4. `/time set day`
5. `/weather clear`
6. `/execute as @a run say Hallo`
7. `/effect give @s minecraft:speed 30 1`
8. `/summon minecraft:zombie ~ ~ ~`
9. `/gamerule keepInventory true`
10. `/bossbar add example "Boss"`
11. `/clone 0 0 0 1 1 1 2 2 2`
12. `/fill 0 60 0 5 65 5 minecraft:stone`
13. `/setblock ~ ~ ~ minecraft:torch`
14. `/scoreboard objectives add punkte dummy`
15. `/team add rot`
16. `/title @a title "Willkommen"`
17. `/playsound minecraft:entity.player.levelup master @s`
18. `/particle minecraft:flame ~ ~1 ~`
19. `/xp add @s 10 levels`
20. `/kill @e[type=minecraft:zombie,distance=..10]`

## Bedrock Edition (20)

1. `/give @s diamond_sword 1`
2. `/gamemode creative @s`
3. `/tp @s 0 64 0`
4. `/time set day`
5. `/weather clear`
6. `/execute as @a run say Hallo`
7. `/effect @s speed 30 1`
8. `/summon zombie ~ ~ ~`
9. `/gamerule keepinventory true`
10. `/clone 0 0 0 1 1 1 2 2 2`
11. `/fill 0 60 0 5 65 5 stone`
12. `/setblock ~ ~ ~ torch`
13. `/scoreboard objectives add punkte dummy`
14. `/title @a title Willkommen`
15. `/playsound random.levelup @s`
16. `/particle minecraft:basic_flame_particle ~ ~1 ~`
17. `/xp 10L @s`
18. `/kill @e[type=zombie,r=10]`
19. `/camerashake add @s 0.5 1 position`
20. `/tickingarea add 0 0 0 10 10 10 test`
