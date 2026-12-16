import assert from "node:assert/strict"
import { test } from "node:test"
import {
    bucketLabel,
    bucketValue,
    SalesPoint,
    shortNumber,
    summarizeSales,
} from "./sales-summary"

const at = (day: number, hour: number) => new Date(2026, 11, day, hour)
const point = (
    day: number,
    hour: number,
    totalSales: number,
    numberOfSales: number,
): SalesPoint => ({ pulledAt: at(day, hour), totalSales, numberOfSales })

test("one day: a bar per pull, also when two in a row are equal", () => {
    const history = [
        point(16, 8, 100_000, 4),
        point(16, 9, 300_000, 10),
        point(16, 10, 500_000, 16), // same step as 9.00
        point(16, 11, 500_000, 16), // nothing sold
    ]
    const summary = summarizeSales(history, [history[3]])

    assert.equal(summary.unit, "hour")
    assert.deepEqual(
        summary.buckets.map((b) => [b.amount, b.count]),
        [
            [100_000, 4],
            [200_000, 6],
            [200_000, 6],
            [0, 0],
        ],
    )
    assert.equal(summary.amount, 500_000)
    assert.equal(summary.count, 16)
    assert.equal(summary.average, 500_000 / 16)
    assert.deepEqual(summary.lastUpdated, at(16, 11))
})

test("more than 24 pulls: a bar per day from dailyHistory", () => {
    const history = Array.from({ length: 30 }, (_, i) =>
        point(10 + Math.floor(i / 10), 8 + (i % 10), (i % 10) * 1000, i % 10),
    )
    const daily = [
        point(10, 17, 9_000, 9),
        point(11, 17, 9_000, 9),
        point(12, 17, 12_000, 6),
    ]
    const summary = summarizeSales(history, daily)

    assert.equal(summary.unit, "day")
    assert.deepEqual(
        summary.buckets.map((b) => b.amount),
        [9_000, 9_000, 12_000],
    )
    assert.equal(summary.amount, 30_000)
    assert.equal(summary.count, 24)
    assert.equal(bucketValue(summary.buckets[2], "average"), 2_000)
})

test("a drop between pulls doesn't make a negative bar or change the total", () => {
    const history = [point(16, 8, 200_000, 5), point(16, 9, 150_000, 4)]
    const summary = summarizeSales(history, [history[1]])

    assert.deepEqual(
        summary.buckets.map((b) => [b.amount, b.count]),
        [
            [200_000, 5],
            [0, 0],
        ],
    )
    assert.equal(summary.amount, 150_000)
})

test("no data: zeros, and no average from dividing by zero", () => {
    const summary = summarizeSales([], [])

    assert.deepEqual(summary.buckets, [])
    assert.equal(summary.amount, 0)
    assert.equal(summary.average, 0)
    assert.equal(summary.lastUpdated, undefined)
    assert.equal(bucketValue({ at: at(16, 8), amount: 0, count: 0 }, "average"), 0)
})

test("labels: hours and Indonesian day names", () => {
    assert.equal(bucketLabel(at(16, 7), "hour"), "07.00")
    assert.match(bucketLabel(at(16, 7), "day"), /^Rab,? 16 Des$/)
})

test("short numbers for bar labels", () => {
    assert.equal(shortNumber(1_250_000), "1,3 jt")
    assert.equal(shortNumber(420_000), "420 rb")
    assert.equal(shortNumber(26_613.4), "26,6 rb")
    assert.equal(shortNumber(14), "14")
    assert.equal(shortNumber(0), "0")
})
