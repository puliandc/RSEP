export class MockRNG {
    constructor(seed = 1, fixedValues = null) {
        this.initialSeed = seed;
        this.seed = seed;
        this.fixedValues = fixedValues;
        this.fixedIndex = 0;
    }

    reset() {
        this.seed = this.initialSeed;
        this.fixedIndex = 0;
    }

    nextFloat() {
        if (this.fixedValues && this.fixedIndex < this.fixedValues.length) {
            return this.fixedValues[this.fixedIndex++];
        }

        // Linear Congruential Generator (LCG)
        // glibc constants: m = 2^31, a = 1103515245, c = 12345
        this.seed = (1103515245 * this.seed + 12345) % 2147483648;
        return this.seed / 2147483648;
    }

    nextInt(min, max) {
        const float = this.nextFloat();
        return Math.floor(float * (max - min + 1)) + min;
    }
}
