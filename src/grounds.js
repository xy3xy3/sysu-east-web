import * as THREE from 'three'
import { terrain } from './waterways.js'
import { groundHeight, libraryPaths } from './library-grade.js'
import { buildBridges } from './bridges.js'

// All coordinates are in the 1:3 reduction of map.jpg, with north at z = 0.
const width = 1564
const height = 1989
const grass = '#98bf69'
const asphalt = '#828b91'
const limestone = '#ebdabe'
const chalk = '#fff8df'

function painter() {
  const canvas = document.createElement('canvas')
  canvas.width = width * 2
  canvas.height = height * 2
  const ctx = canvas.getContext('2d')
  ctx.scale(2, 2)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  function rect(x, z, w, d, fill, radius = 0) {
    ctx.fillStyle = fill
    if (!radius) return ctx.fillRect(x, z, w, d)
    ctx.beginPath()
    ctx.roundRect(x, z, w, d, radius)
    ctx.fill()
  }
  function disc(x, z, r, color) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(x, z, r, 0, 2 * Math.PI)
    ctx.fill()
  }
  function fill(path, color) {
    ctx.fillStyle = color
    ctx.fill(typeof path === 'string' ? new Path2D(path) : path)
  }
  function line(path, w, color, dash = []) {
    ctx.lineWidth = w
    ctx.strokeStyle = color
    ctx.setLineDash(dash)
    ctx.stroke(typeof path === 'string' ? new Path2D(path) : path)
    ctx.setLineDash([])
  }
  function tile(x, z, w, d, interval = 5) {
    rect(x, z, w, d, limestone)
    const grid = new Path2D()
    for (let i = 0; i <= w; i += interval) {
      grid.moveTo(x + i, z)
      grid.lineTo(x + i, z + d)
    }
    for (let i = 0; i <= d; i += interval) {
      grid.moveTo(x, z + i)
      grid.lineTo(x + w, z + i)
    }
    line(grid, 0.42, '#c5af91')
  }
  function road(path, w, color = asphalt) {
    const p = new Path2D(path)
    line(p, w + 3.6, '#d9ceba')
    line(p, w + 1, '#a9a49b')
    line(p, w, color)
  }
  function zebra(x, z, angle = 0, w = 11) {
    ctx.save()
    ctx.translate(x, z)
    ctx.rotate(angle)
    for (let i = 0; i + 0.65 < w; i += 1.35) rect(i - w / 2, -2.6, 0.68, 5.2, chalk)
    ctx.restore()
  }
  return { ctx, canvas, rect, disc, fill, line, tile, road, zebra }
}

function waterways({ ctx, line, fill, disc, rect }) {
  rect(0, 0, width, height, grass)
  // The lake, the winding canal past the western hill and the northern moat.
  const paths = [
    'M568 410 Q568 486 637 509 C664 519 715 507 738 567 C775 651 800 652 722 688 ' +
    'L535 812 Q492 838 473 898 L302 1009 Q269 1016 303 1056 Q327 1090 319 1117 ' +
    'C390 1079 463 1080 455 1220 Q450 1295 420 1311 Q440 1392 319 1387 ' +
    'L267 1399 L289 1418 Q326 1406 375 1411 Q434 1414 445 1353 L475 1254 ' +
    'Q498 1055 400 1077 L331 1083 L322 1063 L410 992 L487 932 Q513 917 534 861 ' +
    'L774 687 Q791 711 787 743 L845 743 Q843 693 841 651 Q840 638 814 631 ' +
    'Q783 615 800 588 L800 494 Q802 475 821 455 Q846 436 855 403 ' +
    'Q857 381 870 375 Q895 371 912 375 L912 304 L894 304 Q867 301 858 328 ' +
    'C850 365 813 364 835 423 C794 451 765 452 731 489 Q622 527 617 388 Z',
    'M966 369 Q976 355 1005 367 Q1166 388 1334 499 L1355 464 Q1287 422 1202 390 ' +
    'Q1140 349 1083 344 C1042 340 1043 300 993 304 L966 304 Z',
  ]
  const banks = new Path2D(paths.join(' '))
  line(banks, 6, '#709659')
  line(banks, 2.6, '#d6cbb0')
  fill(banks, '#579fa5')
  ctx.save()
  ctx.clip(banks)
  line(banks, 14, '#499396')
  line(banks, 5, '#418586')
  line(banks, 1.3, '#98c8b7')
  const shine = ctx.createLinearGradient(400, 380, 810, 870)
  shine.addColorStop(0, '#bef0ef45')
  shine.addColorStop(0.5, '#b6f1ff18')
  shine.addColorStop(1, '#87d1d256')
  fill(banks, shine)
  let seed = 501
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  for (let i = 0; i < 13000; i++) {
    rect(280 + 1080 * random(), 300 + 1110 * random(), random() * 4 + 0.4, 0.55, '#dbffff55')
  }
  ctx.restore()
  const waterMap = document.createElement('canvas')
  waterMap.width = width
  waterMap.height = height
  waterMap.getContext('2d').drawImage(ctx.canvas, 0, 0, width, height)
  disc(798, 624, 12, '#d2c7a8')
  disc(798, 624, 11, '#8fb45d')
  return { paths, waterMap }
}

function city({ road, line, zebra, disc }) {
  const outer = 'M-48 1243 L154 891 C300 621 335 555 557 410 L915 169 ' +
    'C1127 24 1333 44 1648 224'
  const middle = 'M-42 1910 L361 1519 Q675 1202 817 1144 C1080 1025 1300 1064 1630 1308'
  const east = 'M1578 88 L1335 521 Q1165 812 1282 1116 C1394 1394 1349 1561 1404 1714 L1563 2004'
  const west = 'M-43 1098 L790 1956 L869 2084'
  // At the village corner the public road bends east, outside the residences.
  const inner = 'M856 1117 L898 1528 Q900 1549 921 1547 L1063 1540 Q1260 1507 1382 1605 ' +
    'M794 1964 Q940 1884 1102 1865 Q1246 1856 1623 1960 M576 1738 L278 2025 ' +
    'M139 1296 L-36 1466 M1329 515 L1610 725'
  // The satellite screenshot locates the dock about 125 m off the ring road.
  road('M540 379 L465 230 M591 344 L517 199 M483 270 L537 242', 8, '#d9ccab')
  line('M465 230 L517 199', 17, '#afa489')
  line('M404 252 Q495 192 615 125', 4, '#d9d3ba')
  // Village lanes and the neighboring sports grounds across the east road.
  line('M890 1151 L956 1536 M1074 1085 L1115 1298 L1127 1535 M1192 1103 L1324 1561 ' +
    'M868 1293 L1130 1317 L1302 1240 M890 1489 L1137 1431 L1351 1504', 8, '#afa599')
  road('M1450 319 Q1464 425 1580 506 M1331 567 Q1486 559 1543 685 L1552 1079 ' +
    'M1266 1024 L1552 1036 M1269 713 L1496 758 M1384 437 L1510 440', 7)
  road(inner + ' ' + west, 22, '#76828a')
  road(east, 32, '#747f88')
  for (const [path, w] of [[outer, 47], [middle, 35]]) {
    road(path, w, '#727e87')
    line(path, w - 4, '#e3e3d7')
    line(path, w - 5, '#727e87')
    line(path, (w - 4) * 0.55, '#ccd2cd', [5, 8])
    line(path, (w - 4) * 0.55 - 1, '#727e87')
    line(path, 5.6, '#dbd6c2')
    line(path, 4.4, '#8ea959')
  }
  line(inner + ' ' + west + ' ' + east, 0.62, '#f4dc9a', [6, 5])
  for (const [x, z, r] of [[360, 1518, 19], [1280, 1114, 19], [857, 1129, 12],
    [1515, 151, 18], [576, 1738, 13], [20, 1163, 14]]) disc(x, z, r, '#727e87')
  for (const [x, z, a] of [[857, 208, 0.99], [984, 128, 1.06], [302, 1575, 0.79],
    [423, 1455, 0.79], [754, 1174, 1], [895, 1113, 1.17]]) {
    zebra(x, z, a, 36)
  }
}

function academicRoads({ fill, rect, tile, line, road, zebra, disc }) {
  // Ring road, north entrance and paths to the six Lan Garden buildings.
  fill('M842 224 L977 144 L986 294 L897 294 L889 237Z', asphalt)
  fill('M703 350 L875 244 L910 275 L908 303 Q859 282 855 315 Q854 368 824 377 ' +
    'L827 408 L754 439Z', '#d7ceb7')
  road('M905 220 L905 291 L980 291 L973 165 M1139 192 L1139 346 M1141 215 ' +
    'L1390 215 Q1440 211 1395 171 M1290 152 L1290 250 L1359 367 L1240 367 ' +
    'M1343 340 L1416 378 M1232 403 Q1270 404 1288 374 L1317 314 M1215 352 L1259 349 L1313 306', 9)
  line('M974 241 L1140 241 M1280 226 L1280 123 L1403 123 M1270 293 L1350 293 ' +
    'M1000 241 L1000 169 L1045 166 M1031 289 L990 289 M1327 234 L1411 192', 5, limestone)
  rect(1146, 221, 125, 14, '#b8b7aa')
  rect(1034, 259, 100, 67, '#c9c4b2')
  rect(1177, 321, 65, 48, asphalt)
  rect(891, 401, 102, 283, '#89be52', 2)
  line('M910 400 L910 689 M969 400 L969 689 M880 404 L880 687 M1000 407 L1000 690 ' +
    'M856 478 H1021 M856 541 H1045 M865 564 H1020 M860 641 H1034', 4.8, limestone)
  rect(918, 462, 43, 217, '#8cc454')
  for (let z = 462; z < 675; z += 19) {
    // A very soft mowing variation, not the high-contrast stripes of a pitch.
    rect(918, z, 43, 9.5, '#89c252')
  }
  tile(855, 681, 161, 42, 7)
  rect(882, 723, 116, 12, '#948f86')
  tile(925, 706, 30, 35, 5)
  tile(854, 534, 169, 12, 6)
  line('M910 499 H969', 3.1, limestone)
  tile(928,489,24,20,2)
  fill('M781 681 H859 V708 H792 L694 787 L677 767Z', limestone)
  fill('M839 740 L778 741 L682 799 L623 845 L645 887 L818 878 L846 831Z', '#9bbd65')
  line('M780 753 L815 753 L837 769 L837 793 M628 837 L742 755 L795 754 ' +
    'M736 761 L744 860 M695 791 L695 860 M658 823 L658 849', 5, limestone)
  line('M850 695 L860 695 ' +
    'M1041 465 L1034 665 L1134 667 M1033 488 H1100 M1033 539 H1090 M1033 595 H1094 ' +
    'M1034 640 H1092 M820 465 L820 559 H853 M845 459 V621 M991 839 V870', 6, limestone)
  // Public lecture halls open onto a planted verge, with short approach walks.
  line('M1199 457 L1166 568 Q1152 618 1132 677 M1140 483 L1190 483 ' +
    'M1153 503 H1195 M1158 554 H1179 M1148 602 H1168 M1133 652 H1150', 3.8, limestone)
  line('M1219 443 L1181 570 Q1162 638 1101 806', 19, '#d3ae9d')
  road('M1219 443 L1181 570 Q1162 638 1101 806 Q1084 874 995 874 H816 ' +
    'Q699 876 627 953 L526 1046 Q511 1059 511 1110 V1170 ' +
    'M1144 686 H1034 V463 ' +
    'M1097 821 L1215 821 L1225 661 M1207 479 L1297 515 L1256 628', 9)
  road('M863 458 L875 397 M849 458 H1014 L1061 394 M860 458 L860 674 ' +
    'M1010 457 L1010 681 M1221 457 H1130', 7)
  const northRoad = 'M197 934 Q301 660 477 540 Q538 504 636 494 ' +
    'Q707 486 761 443 C935 342 1130 376 1324 512'
  road(northRoad, 13)
  road('M1237 377 L1206 484', 11)
  tile(907, 210, 67, 61, 6)
  tile(918, 198, 44, 20)
  rect(923, 197, 33, 15, '#7cac45', 1.8)
  rect(925, 209, 29, 2, '#dc6747')
  road('M905 197 V391 M973 148 V385', 12)
  line('M905 239 V377 M973 206 V377', 0.45, chalk, [4, 6])
  rect(914, 276, 51, 102, '#7bb049', 6)
  rect(914, 281, 51, 2.4, '#dae995')
  rect(914, 373, 51, 2.4, '#dae995')
  line(northRoad, 0.46, '#f8ebbf', [6, 7])
  for (const [x, z, a] of [[904, 272, 0], [973, 272, 0], [904, 375, 0], [974, 375, 0],
    [940, 384, Math.PI / 2], [941, 458, Math.PI / 2], [939, 873, Math.PI / 2],
    [1092, 835, 0.65], [1218, 431, 0.31]]) zebra(x, z, a, 10)
}

function westRoads({ line, road, disc, fill }) {
  line('M170 1041 L302 1092 L164 1094 M169 1149 L302 1092 M269 968 L423 835 ' +
    'M329 943 L295 886 L318 777 L380 730 M282 898 L315 870 L354 883 L381 855 L340 782 ' +
    'M341 754 L415 861 M371 924 L339 873 L417 815 M375 824 L293 758', 5.5, limestone)
  line('M426 644 L502 625 L563 698 L632 617 L670 627 L690 541 ' +
    'M517 716 L576 655 L556 611 M381 812 Q489 735 531 707 M555 553 L614 566 L690 579 ' +
    'M314 777 C447 728 436 767 517 665 M433 698 C428 773 544 739 517 798 ' +
    'M466 841 Q507 883 533 856 M521 814 Q550 788 596 774 Q685 717 700 684 ' +
    'Q770 676 726 605 M281 1123 Q334 1252 444 1132 M303 1373 ' +
    'Q306 1220 381 1196 L410 1147', 2.9, '#d7bf9a')
  road('M196 934 L167 991 L150 1019 L131 1096 L128 1176 M130 1095 L293 1095 ' +
    'M157 998 L241 998 L302 1065 M129 1177 Q257 1355 326 1364 Q401 1375 420 1282 ' +
    'M476 1334 L482 1100 Q484 1053 524 1020 M413 1276 L507 1363 M333 1445 L434 1388 L476 1332 ' +
    'M300 735 L311 851 M327 753 L383 707 M434 588 L455 617 L541 637 ' +
    'M446 621 L562 537 M470 604 L544 556 L579 604 M544 514 L578 576 L638 599 ' +
    'M577 579 L663 579 L707 629 M516 644 L546 678 L595 651 L655 724', 8)
  road('M253 1004 L487 830 L525 792 L796 540 L851 540 M303 1077 L542 895 ' +
    'L790 694 H848 M508 811 L569 883 L625 958 M516 1033 L592 940 M556 879 L611 941 ' +
    'M637 950 L672 995 H891 M657 919 L624 879 M664 1001 L664 1159 L693 1159', 11)
  fill('M495 817 L526 794 L588 871 L553 895 Z', limestone)
  road('M511 805 L569 883', 19)
  line('M309 1079 L354 1040 L419 992 M716 610 L807 532', 16, limestone)
  line('M333 1062 L420 997', 10, asphalt)
  for (const [x, z] of [[349, 949], [409, 905], [455, 869], [575, 748], [629, 699], [680, 651]]) {
    line(`M${x - 21} ${z - 28} l78 106`, 5.7, '#e2d5b9')
  }
  fill('M233 1027 L303 1076 L306 1107 L247 1146 Q218 1101 233 1027Z', '#d5b597')
  disc(303, 1092, 32, '#dfd1ba')
  disc(303, 1092, 28, '#90b460')
  disc(303, 1092, 20, asphalt)
  disc(303, 1092, 10, '#d7d3ba')
  disc(303, 1092, 8.5, '#8db056')
}

function residenceRoads({ line, road, disc, fill, zebra }) {
  road('M695 1278 L788 1278 L794 1246 L819 1490 L780 1494 L699 1557 ' +
    'M579 1388 Q615 1452 699 1557 M749 1533 L680 1458 L619 1396 L755 1268 ' +
    'M469 1576 L616 1446 M889 1691 L1074 1677 ' +
    'M901 1784 L928 1874 M652 1770 L805 1671 M729 1858 L869 1759 M777 1903 L908 1802', 8)
  // In the 2021 flyover (00:49), the crossroads between the dining halls
  // has brick walks, a lawn on the Gezhi side and four short crossings.
  fill('M589 1667 L683 1577 Q694 1568 703 1580 L730 1609 L612 1691Z', '#a7bd67')
  fill('M720 1549 L778 1496 L878 1484 L884 1555 L750 1606Z', '#d8caab')
  fill('M780 1634 L869 1599 L881 1710 L865 1723Z', '#d8caab')
  const lanes = 'M615 1699.7 L748 1611 Q809 1582 881 1564 L891 1733 ' +
    'M699 1557 L748 1611 L871 1741 M913 1756 L1081 1739'
  line(lanes, 14, '#d7ad96')
  line(lanes, 8, asphalt)
  zebra(738, 1600, -.74, 8)
  zebra(758, 1622, -.76, 8)
  zebra(735, 1620, .98, 8)
  zebra(762, 1605, 1.15, 8)
  line('M649 1470 Q721 1429 658 1349 M581 1666 L699 1557 M615 1699.7 L579 1727 ' +
    'M881 1564 L895 1549 M1067 1556 L1094 1857 M881 1564 L975 1559 L1067 1556 ' +
    'M975 1559 L978 1625 L1000 1868 M581 1666 L542 1624 M634 1617 L613 1592 ' +
    'M803 1278 L872 1272 M792 1239 L861 1235 ' +
    'M792 1318 L872 1314 M775 1361 L872 1353 M747 1405 L878 1395 M749 1461 L879 1451 ' +
    'M793 1477 L842 1472 M673 1661 L846 1901 ' +
    'M884 1626 L1072 1618 ' +
    'M924 1815 L1087 1807 M932 1874 L1089 1866', 4, limestone)
  disc(891, 1760, 32, '#beb391')
  disc(891, 1760, 28, asphalt)
  disc(891, 1760, 19, '#e0dbbd')
  disc(891, 1760, 17, '#659d4c')
}

function sports({ ctx, rect, disc, line, tile, road }, box) {
  function stadium(x, z) {
    ctx.save()
    ctx.translate(x, z)
    rect(-61, -106, 122, 212, '#65ada1', 5)
    rect(-56, -101, 112, 202, '#c55848', 56)
    rect(-45, -90, 90, 180, '#78ab59', 45)
    for (let i = 0; i < 12; i++) {
      rect(-37, -54 + i * 9, 74, 9, i % 2 ? '#499351' : '#68aa56')
    }
    const lanes = new Path2D()
    for (let i = 0; i <= 8; i++) {
      const radius = 45 + 1.3 * i
      lanes.roundRect(-radius, -45 - radius, 2 * radius, 90 + 2 * radius, radius)
    }
    line(lanes, 0.25, '#ffe1c7')
    line('M-34 -52 H34 V52 H-34 Z M-34 0 H34', 0.6, chalk)
    const circle = new Path2D()
    circle.arc(0, 0, 9, 0, 2 * Math.PI)
    line(circle, 0.5, chalk)
    disc(0, 0, 0.62, chalk)
    for (const sign of [-1, 1]) {
      ctx.save()
      ctx.scale(sign, sign)
      line('M-20 -52 V-36 H20 V-52 M-10 -52 V-46 H10 V-52 ' +
        'M-7 -36 Q0 -30 7 -36 M45 -42 H55 M45 -40 H55 M45 41 H55', 0.48, chalk)
      disc(0, -40, 0.6, chalk)
      ctx.restore()
      const end = z + sign * 52
      box(x, 2.6, end, 8, 0.2, 0.2, chalk)
      for (const side of [-1, 1]) {
        box(x + side * 3.9, 1.3, end, 0.2, 2.6, 0.2, chalk)
        box(x + side * 54, 10, z + sign * 77, 0.8, 20, 0.8, '#bcc8c6')
        box(x + side * 54, 21, z + sign * 77, 6, 3, 1, '#667279')
        for (let i = -2; i <= 2; i++) {
          box(x + side * 54 + i * 1.1, 21, z + sign * 76.4, 0.9, 2.6, 0.25, '#ffffed')
        }
      }
    }
    ctx.restore()
  }
  function court(x, z, tennis) {
    ctx.save()
    ctx.translate(x, z)
    rect(-9.2, -16.5, 18.4, 33, '#cb7563')
    if (tennis) {
      rect(-5.7, -12, 11.4, 24, '#529886')
      line('M-5.7 -12 H5.7 V12 H-5.7 Z M-4.4 -12 V12 M4.4 -12 V12 ' +
        'M-4.4 -6.4 H4.4 M-4.4 6.4 H4.4 M0 -6.4 V6.4', 0.36, chalk)
      box(x, 0.55, z, 13, 1.1, 0.15, '#546d61')
      box(x, 1.13, z, 13, 0.11, 0.17, chalk)
    } else {
      rect(-7.5, -14, 15, 28, '#6da492')
      line('M-7.5 -14 H7.5 V14 H-7.5Z M-7.5 0 H7.5', 0.32, chalk)
      const rings = new Path2D()
      rings.arc(0, 0, 2, 0, 2 * Math.PI)
      for (const sign of [-1, 1]) {
        ctx.save()
        ctx.scale(1, sign)
        rect(-2.5, 8, 5, 6, '#cb7059')
        line('M-2.5 14 V8 H2.5 V14 M-6.5 14 V12 A6.5 6.5 0 0 1 6.5 12 V14', 0.3, chalk)
        ctx.restore()
        rings.moveTo(1.8, sign * 8)
        rings.arc(0, sign * 8, 1.8, 0, 2 * Math.PI)
        box(x, 1.7, z + sign * 14, 0.25, 3.4, 0.25, '#286e6c')
        box(x, 3.4, z + sign * 14, 1.8, 1.1, 0.2, chalk)
      }
      line(rings, 0.32, chalk)
    }
    ctx.restore()
  }
  stadium(1152, 935)
  stadium(593, 1135)
  stadium(1343, 860)
  for (let col = 0; col < 5; col++) {
    for (const z of [988, 1022]) court(1301 + col * 20, z, true)
    for (const z of [614, 648, 682, 716]) court(1334 + col * 19, z, false)
  }
  tile(1415, 647, 53, 97)
  rect(1422, 652, 38, 85, '#68cfdd')
  for (let i = 0; i < 8; i++) rect(1424 + i * 4.8, 655, 0.6, 78, '#459bbd')
  tile(665, 1004, 219, 71)
  tile(765, 890, 124, 104)
  tile(989, 947, 106, 102)
  for (let col = 0; col < 5; col++) {
    for (let row = 0; row < 3; row++) {
      court(795 + col * 19, 909 + row * 34, false)
      if (row < 2) court(775 + col * 19, 1022 + row * 34, false)
    }
    if (col !== 3) court(1001 + col * 20, 1029, true)
    if (col < 3) court(1001 + col * 20, 978, true)
    if (col < 4) {
      court(682 + col * 21, 1021, true)
      court(682 + col * 21, 1056, true)
      court(682 + col * 21, 1092, true)
    }
    if (col < 2) court(682 + col * 21, 1131, true)
  }
  road('M894 889 V1065 M895 1043 H986 V884 M895 910 H986', 7)
  tile(691, 922, 94, 74, 4)
}

// Shared geometry for the bridge parapets, field equipment and garden details.
function fixtures(scene) {
  const cubes = []
  function box(x, y, z, w, h, d, color, yaw = 0, pitch = 0) {
    const matrix = new THREE.Matrix4().makeRotationY(yaw)
    if (pitch) matrix.multiply(new THREE.Matrix4().makeRotationX(pitch))
    matrix.scale(new THREE.Vector3(w, h, d))
    matrix.setPosition(x, y + groundHeight(x,z), z)
    cubes.push({ matrix, color })
  }
  function build() {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(),
      new THREE.MeshLambertMaterial(), cubes.length)
    cubes.forEach(({ matrix, color }, i) => {
      mesh.setMatrixAt(i, matrix)
      mesh.setColorAt(i, new THREE.Color(color))
    })
    mesh.receiveShadow = mesh.castShadow = true
    mesh.name = 'Bridges and garden fixtures'
    scene.add(mesh)
  }
  return { box, build }
}

function landscape(box) {
  buildBridges(box)
  const planter = '#578d47'
  for (const x of [915, 964]) {
    box(x, 0.46, 326, 1.8, 1, 87, planter)
    box(x, 0.42, 326, 3.8, 0.9, 86, '#73a542')
  }
  for (const x of [919, 960]) {
    for (const z of [492, 611]) {
      const d = z < 500 ? 57 : 122
      const count = Math.ceil(d/5)
      for (let j=0; j<count; j++) {
        const mid = z - d/2 + d*(j+.5)/count
        const pitch = -Math.atan2(groundHeight(x,mid+1)-groundHeight(x,mid-1),2)
        box(x, .38, mid, 1.7, .96, d/count+.04, '#659344', 0, pitch)
        box(x, .88, mid, 1.6, .15, d/count+.04, '#aec751', 0, pitch)
      }
    }
  }
  for (const x of [920, 962]) {
    for (let z = 282; z <= 370; z += 8) {
      box(x, 0.54, z, 1.9, 1.1, 3, '#93ad42')
    }
  }
}

function streetDetails({ ctx, rect }, box) {
  const paints = ['#f7f3de', '#4a5860', '#7390ac', '#e6eaea', '#bd5943', '#f6e8cc', '#548c89']
  let seed = 0
  function car(x, z, angle, y = 0) {
    seed = (seed * 17 + 11) % 109
    const tint = paints[seed % paints.length]
    const length = 4.1 + (seed % 4) * 0.24
    box(x, y + 0.6, z, 1.98, 0.82, length, tint, angle)
    box(x, y + 1.19, z, 1.78, 0.55, length * 0.63, '#344e5b', angle)
    box(x, y + 1.5, z, 1.77, 0.16, length * 0.52, tint, angle)
    for (const end of [-1, 1]) {
      const d = end * length * 0.31
      box(x + Math.sin(angle) * d, y + 0.33, z + Math.cos(angle) * d,
        2.02, 0.53, 0.62, '#384145', angle)
    }
  }
  function parking(x, z, n) {
    rect(x - 0.75, z - 1, n * 3.1 + 1.5, 11, '#9ca2a3', 1)
    rect(x, z, n * 3.1, 0.35, chalk)
    for (let i = 0; i <= n; i++) {
      rect(x + i * 3.1, z, 0.37, 5.6, chalk)
      if (i < n && (13 * i + x) % 19 < 11) car(x + 1.6 + i * 3.1, z + 2.9, 0)
    }
  }
  parking(1156, 223, 34)
  parking(1003, 901, 16)
  parking(1179, 356, 19)
  parking(1173, 791, 12)
  parking(914, 1026, 17)
  for (const [x, z, angle, y] of [
    [908, 233, 0], [970, 247, 0], [902, 314, 0, 0.45], [975, 337, 0, 0.45],
    [903, 362, 0, 0.45], [1136, 273, 0], [875, 396, -1.34], [810, 421, -1.12],
    [788, 435, -1.11], [1009, 380, 1.52], [1089, 406, 1.34], [1099, 808, -0.32],
    [952, 871, 1.57], [857, 811, 0], [1057, 864, -1.15], [1150, 664, -0.32],
    [598, 503, -1.45, 0.45], [475, 542, -0.99], [333, 947, -0.92],
    [654, 351, -0.98], [698, 332, -0.98], [732, 283, -0.98], [784, 267, -0.98],
    [817, 226, -0.98], [892, 198, -0.98], [933, 143, -1.0], [952, 155, -1.05],
    [1039, 98, -1.2], [1243, 86, 1.55], [1258, 70, 1.48],
    [315, 1575, -0.78], [485, 1410, -0.78], [827, 1150, -1.12],
    [950, 1090, -1.36], [1198, 1094, 1.26], [1252, 977, 0.1],
    [887, 1408, 0.1], [897, 1495, 0.1], [932, 1543, 1.62],
  ]) car(x, z, angle, y)

  // Short perpendicular parking bays along the lawn, west of the crossing.
  const heading = Math.atan2(2, 3)
  const dx = Math.cos(heading), dz = -Math.sin(heading)
  ctx.save()
  ctx.translate(683, 1646)
  ctx.rotate(-heading)
  rect(0, -3.1, 46.5, 6.2, '#969c9f')
  for (let i = 0; i <= 15; i++) {
    const t = 3.1 * i
    rect(t, -3, .35, 5.8, chalk)
    if (i < 15 && i % 3 !== 0) car(683 + (t + 1.55) * dx, 1646 + (t + 1.55) * dz, heading)
  }
  ctx.restore()

  function lamp(x, z, side) {
    box(x, 0.45, z, 0.55, 0.9, 0.55, '#657178')
    box(x, 3.6, z, 0.21, 7.2, 0.21, '#788486')
    box(x + 0.77 * side, 7.15, z, 1.65, 0.19, 0.23, '#6c767a')
    box(x + 1.66 * side, 7.2, z, 1.35, 0.31, 0.58, '#566169')
    box(x + 1.66 * side, 7.01, z, 1.12, 0.13, 0.5, chalk)
  }
  for (const side of [-1, 1]) {
    for (let z = 208; z <= 381; z += 22) lamp(939 + side * 26.6, z, side)
    for (let z = 470; z < 680; z += 24) lamp(940 + side * 24.5, z, -side)
    for (let z = 720; z <= 818; z += 28) lamp(940 + side * 69, z, -side)
    for (let z = 918; z <= 1040; z += 29) lamp(940 + side * 41, z, side)
  }
  function flowerBed(x, z, width, depth) {
    box(x, 0.31, z, width + 0.8, 0.62, depth + 0.7, '#c6ae92')
    box(x, 0.65, z, width + 0.95, 0.19, depth + 0.95, '#f2d7b6')
    box(x, 0.97, z, width, 0.57, depth, '#61882f')
    const colors = ['#d94943', '#ec6346', '#eda145', '#f47e5d']
    for (let i = 0; i < width - 0.4; i += 0.88) {
      for (let j = 0; j < depth - 0.2; j += 0.9) {
        const k = Math.floor(33 * i + 14 * j) % 4
        box(x - width / 2 + i + 0.41, 1.32, z - depth / 2 + j + 0.41,
          0.81, 0.3 + 0.07 * k, 0.8, colors[k])
      }
    }
  }
  flowerBed(939.5, 208.5, 29, 2.9)
  for (const x of [915, 964]) {
    for (const z of [220, 240, 259]) flowerBed(x, z, 2, 11)
  }
  for (const z of [279, 377]) flowerBed(939.5, z, 45, 1.8)
  for (const x of [899, 979]) flowerBed(x, 687, 24, 1.8)
  // Give the square a crisp stone border at close camera distances.
  for (const x of [919, 960]) box(x, 0.04, 235, 0.72, 0.08, 47, '#b3987a')
  for (const z of [211, 258]) box(939.5, 0.05, z, 41, 0.1, 0.69, '#b3987a')
}

// Continue roads across the larger landscape below the map, also excluding
// every road corridor from procedural tree placement beyond the texture.
function extensions(box) {
  const paths = [
    [47, 35, 1098, -375, 1805], [47, 1531, 152, 2290, 635],
    [35, 81, 1792, -543, 2390], [35, 1504, 1220, 2160, 1704],
    [32, 1497, 1884, 1922, 2660], [22, 1441, 635, 2095, 1100],
    [22, 1511, 1928, 2277, 2124], [22, 369, 1939, -117, 2406],
    [22, 766, 1933, 1140, 2524], [22, 66, 1210, -220, 916],
    [22, 47, 1385, -421, 1840],
  ].map(([w, x, z, x2, z2], i) => {
    const length = Math.hypot(x2 - x, z2 - z)
    const a = Math.atan2(x2 - x, z2 - z)
    box((x + x2) / 2, -0.21 - i * 0.002, (z + z2) / 2, w, 0.11, length, '#727e87', a)
    if (w > 32) {
      box((x + x2) / 2, -0.1, (z + z2) / 2, 4.4, 0.07, length, '#8ea959', a)
    }
    return { x, z, dx: Math.sin(a), dz: Math.cos(a), w, length }
  })
  return (x, z) => !paths.some(p => {
    const u = x - p.x
    const v = z - p.z
    const d = u * p.dx + v * p.dz
    return d >= 0 && d < p.length && Math.abs(u * p.dz - v * p.dx) <= p.w / 2 + 1
  })
}

function grassMask(canvas, outside) {
  const sample = document.createElement('canvas')
  sample.width = width
  sample.height = height
  const ctx = sample.getContext('2d')
  ctx.drawImage(canvas, 0, 0, width, height)
  const rgba = ctx.getImageData(0, 0, width, height).data
  const mask = new Uint8Array(width * height)
  for (let i = 0; i < mask.length; i++) {
    const k = i * 4
    mask[i] = rgba[k] === 152 && rgba[k + 1] === 191 && rgba[k + 2] === 105
  }
  return (x, z) => x >= 0 && z >= 0 && x < width && z < height
    ? !!mask[Math.floor(z) * width + Math.floor(x)]
    : outside(x, z)
}

// Bake low-frequency fading into the existing map. This pass comes after
// grassMask: changing paint must not change where vegetation is placed.
function weatherGround(ctx) {
  const size=160
  const tile=document.createElement('canvas')
  tile.width=tile.height=size
  const ink=tile.getContext('2d')
  const pixels=ink.createImageData(size,size)
  const noise=(x,y,cells,seed)=>{
    const sx=x*cells/size,sy=y*cells/size,ix=Math.floor(sx),iy=Math.floor(sy)
    const hash=(i,j)=>{
      let h=Math.imul(i%cells+13,1597334677)^Math.imul(j%cells+19,3812015801)^seed
      h=Math.imul(h^(h>>>16),0x45d9f3b)
      return ((h^(h>>>16))>>>0)/4294967296
    }
    const ax=sx-ix,ay=sy-iy
    const u=ax*ax*(3-2*ax),v=ay*ay*(3-2*ay)
    return THREE.MathUtils.lerp(THREE.MathUtils.lerp(hash(ix,iy),hash(ix+1,iy),u),
      THREE.MathUtils.lerp(hash(ix,iy+1),hash(ix+1,iy+1),u),v)
  }
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const n=.31*noise(x,y,4,21)+.25*noise(x,y,12,41)+.28*noise(x,y,28,57)+.16*noise(x,y,64,79)
    const k=(y*size+x)*4
    const tone=Math.max(72,Math.min(247,Math.round(192+174*(n-.5))))
    pixels.data[k]=tone+5
    pixels.data[k+1]=tone+4
    pixels.data[k+2]=tone
    pixels.data[k+3]=255
  }
  ink.putImageData(pixels,0,0)
  ctx.save()
  // A small saturation correction leaves court and path markings legible.
  ctx.globalCompositeOperation='saturation'
  ctx.globalAlpha=.22
  ctx.fillStyle='hsl(58,21%,50%)'
  ctx.fillRect(0,0,width,height)
  ctx.globalCompositeOperation='multiply'
  ctx.globalAlpha=.42
  ctx.fillStyle=ctx.createPattern(tile,'repeat')
  ctx.fillRect(0,0,width,height)
  ctx.restore()
}

// The whole campus albedo has a fixed pixel budget. Use the same Lambert
// draw and texture, but fill in material detail from world-locked coordinates
// at walking distance. Derivative fade keeps the repeating joints and
// aggregate from crawling across the pavement at a grazing angle.
function groundDetail(mesh) {
  if (!mesh) return
  const material = mesh.material
  material.customProgramCacheKey = () => 'campus-ground-detail-v1'
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 vGroundXZ;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        vGroundXZ = (modelMatrix * vec4(transformed, 1.)).xz;
      `)
    shader.fragmentShader = `
      varying vec2 vGroundXZ;
      float stoneHash(vec2 p) {
        vec3 v = fract(vec3(p.xyx) * vec3(.1031,.1099,.11117));
        v += dot(v,v.yzx + 33.33);
        return fract((v.x + v.y) * v.z);
      }
    ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 ink = diffuseColor.rgb;
      vec2 derivative = fwidth(vGroundXZ);
      float footprint = max(derivative.x, derivative.y);
      // Respect the baked field markings and shadows; the existing colour
      // separates sandstone, bitumen and the low-saturation green areas.
      float warm = (ink.r - ink.g) / max(ink.g,.12);
      float stone = smoothstep(.072,.135,warm) * (1.-smoothstep(.34,.58,warm));
      stone *= smoothstep(.20,.36,ink.g) * smoothstep(.024,.072,ink.g-ink.b);
      float turf = smoothstep(.06,.19,(ink.g-ink.r)/max(.12,ink.g))
        * smoothstep(.08,.25,(ink.g-ink.b)/max(.12,ink.g));
      float darkPave = (1.-smoothstep(.07,.28,abs(warm))) *
        smoothstep(.085,.15,ink.g) * (1.-smoothstep(.29,.46,ink.g));
      float lum = dot(outgoingLight,vec3(.2126,.7152,.0722));
      vec3 mottled = mix(outgoingLight,vec3(1.04,1.015,.89)*lum, .23*turf);
      mottled = mix(mottled,vec3(1.045,1.0,.973)*lum,darkPave*.56);
      mottled *= 1. - .09*darkPave - .075*turf;

      vec2 slab = vGroundXZ / vec2(.84,.54);
      vec2 aa = min(vec2(.24),derivative / vec2(.84,.54));
      if (footprint < .18) {
        slab.x += .5 * mod(floor(slab.y),2.);
        vec2 uv = fract(slab);
        vec2 edge = min(uv,1.-uv);
        float grit = stoneHash(floor(vGroundXZ * 31.)) - .5;
        float washed = stoneHash(floor(slab)) - .5;
        float across = 1. - smoothstep(.013,max(.021,aa.x),edge.x);
        float down = 1. - smoothstep(.019,max(.027,aa.y),edge.y);
        float joints = max(across, down);
        float steps = 1.-smoothstep(.038,.18,footprint);
        float coarse = 1.-smoothstep(.020,.080,footprint);
        float fine = 1.-smoothstep(.006,.031,footprint);
        float small = stoneHash(floor(vGroundXZ * 7.)) - .5;
        mottled *= 1. + turf * (.083 * small * coarse + .10 * grit * fine);
        mottled *= 1. + darkPave * (.058 * small * coarse + .17 * grit * fine);
        mottled *= 1. + stone * (steps * (.088 * washed - .135 * joints) + .12 * grit * fine);
      }
      outgoingLight = mottled;
      #include <opaque_fragment>
    `)
  }
}

export function buildGrounds(scene) {
  const p = painter()
  const { box, build } = fixtures(scene)
  const canals = waterways(p)
  academicRoads(p)
  westRoads(p)
  residenceRoads(p)
  city(p)
  sports(p, box)
  libraryPaths(p, box)
  landscape(box)
  streetDetails(p, box)
  const outside = extensions(box)
  build()
  const isGrass = grassMask(p.canvas, outside)
  weatherGround(p.ctx)
  terrain(scene, p.canvas, canals)
  groundDetail(scene.getObjectByName('Campus grounds'))
  return isGrass
}
