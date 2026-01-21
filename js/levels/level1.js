export const Level1 = {
    id: 1,
    name: "初入江湖",
    gridSize: { rows: 6, cols: 6 },
    playerStart: { x: 0, y: 5 },
    exitPosition: { x: 5, y: 0 },
    walls: [
        { x: 1, y: 1 },
        { x: 2, y: 1 },
        { x: 3, y: 4 },
        { x: 4, y: 4 }
    ],
    monsters: [
        {
            id: "m1",
            type: "basic",
            name: "小喽啰",
            x: 3,
            y: 2,
            hp: 2,
            attack: 2,
            range: 1,
            defense: 0
        },
        {
            id: "m2",
            type: "archer",
            name: "射手",
            x: 5,
            y: 5,
            hp: 1,
            attack: 1,
            range: 3,
            defense: 0
        }
    ]
};
