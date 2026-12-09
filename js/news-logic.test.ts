import test from 'node:test';
import assert from 'node:assert/strict';
import newsLogic from './news-logic.js';

const {
    normalizeImpact,
    normalizeEvents,
    filterEvents,
    groupEventsByDay,
    computeNewsSummary,
    formatCountdown,
    formatLiveCountdown,
    extractCurrencies
} = newsLogic;

const SAMPLE_RAW = [
    {
        title: 'CPI y/y',
        country: 'USD',
        date: '2026-12-09T08:30:00-05:00',
        impact: 'High',
        forecast: '2.7%',
        previous: '2.6%'
    },
    {
        title: 'ECB Rate Decision',
        country: 'EUR',
        date: '2026-12-10T08:15:00-05:00',
        impact: 'High',
        forecast: '3.00%',
        previous: '3.25%'
    },
    {
        title: 'Bank Holiday',
        country: 'JPY',
        date: '2026-12-09T00:00:00-05:00',
        impact: 'Holiday',
        forecast: '',
        previous: ''
    },
    {
        title: 'Retail Sales m/m',
        country: 'GBP',
        date: '2026-12-09T02:00:00-05:00',
        impact: 'Medium',
        forecast: '0.4%',
        previous: '-0.1%'
    }
];

test('normalizeImpact maps standard labels cleanly', () => {
    assert.equal(normalizeImpact('High'), 'High');
    assert.equal(normalizeImpact('medium'), 'Medium');
    assert.equal(normalizeImpact('Holiday'), 'Holiday');
    assert.equal(normalizeImpact('low'), 'Low');
});

test('normalizeEvents sorts chronologically and handles Holiday All Day formatting', () => {
    const events = normalizeEvents(SAMPLE_RAW, { timeZone: 'America/New_York' });
    assert.equal(events.length, 4);
    assert.equal(events[0].title, 'Bank Holiday');
    assert.equal(events[0].timeLabel, 'All Day');
    assert.equal(events[1].country, 'GBP');
    assert.equal(events[2].title, 'CPI y/y');
    assert.equal(events[2].dateKey, '2026-12-09');
    assert.equal(events[3].dateKey, '2026-12-10');
});

test('filterEvents filters by day, impact, currency, and search query', () => {
    const events = normalizeEvents(SAMPLE_RAW, { timeZone: 'America/New_York' });
    const nowMs = Date.parse('2026-12-09T07:00:00-05:00');

    assert.equal(filterEvents(events, { day: 'today' }, nowMs, 'America/New_York').length, 3);
    assert.equal(filterEvents(events, { day: 'tomorrow' }, nowMs, 'America/New_York').length, 1);
    assert.equal(filterEvents(events, { day: 'upcoming' }, nowMs, 'America/New_York').length, 4);
    assert.equal(filterEvents(events, { day: 'upcoming' }, Date.parse('2026-12-10T07:00:00-05:00'), 'America/New_York').length, 1);
    assert.equal(filterEvents(events, { impact: 'High' }, nowMs, 'America/New_York').length, 2);
    assert.equal(filterEvents(events, { currency: 'USD' }, nowMs, 'America/New_York').length, 1);
    assert.equal(filterEvents(events, { search: 'cpi' }, nowMs, 'America/New_York')[0].title, 'CPI y/y');
});

test('groupEventsByDay and computeNewsSummary report accurate day flags and next high countdown', () => {
    const events = normalizeEvents(SAMPLE_RAW, { timeZone: 'America/New_York' });
    const nowMs = Date.parse('2026-12-09T07:00:00-05:00');
    const groups = groupEventsByDay(events, nowMs, 'America/New_York');

    assert.equal(groups.length, 2);
    assert.equal(groups[0].isToday, true);
    assert.equal(groups[0].highCount, 1);
    assert.equal(groups[1].isTomorrow, true);

    const summary = computeNewsSummary(events, nowMs, 'America/New_York');
    assert.equal(summary.totalCount, 4);
    assert.equal(summary.highCount, 2);
    assert.equal(summary.todayHighCount, 1);
    assert.equal(summary.nextHigh.title, 'CPI y/y');
    assert.equal(summary.nextHigh.countdownLabel, 'In 1h 30m');
    assert.equal(summary.nextHigh.liveCountdown, '01:30:00');
    assert.equal(formatCountdown(0), 'Live now');
});

test('formatLiveCountdown formats seconds, hours, days, live, and released states', () => {
    assert.equal(formatLiveCountdown(45 * 1000), '00:45');
    assert.equal(formatLiveCountdown((1 * 3600 + 4 * 60 + 5) * 1000), '01:04:05');
    assert.equal(formatLiveCountdown((26 * 3600) * 1000), '1d 02:00:00');
    assert.equal(formatLiveCountdown(-5 * 60 * 1000), 'Live now');
    assert.equal(formatLiveCountdown(-20 * 60 * 1000), 'Released');
});

test('computeNewsSummary nextEvent picks nearest timed event regardless of impact and skips All Day holidays', () => {
    const events = normalizeEvents(SAMPLE_RAW, { timeZone: 'America/New_York' });
    const nowMs = Date.parse('2026-12-09T01:30:00-05:00');
    const summary = computeNewsSummary(events, nowMs, 'America/New_York');
    assert.equal(summary.nextEvent.title, 'Retail Sales m/m');
    assert.equal(summary.nextEvent.liveCountdown, '30:00');
    assert.equal(summary.nextHigh.title, 'CPI y/y');
});

test('extractCurrencies orders major trading currencies first', () => {
    const events = normalizeEvents(SAMPLE_RAW, { timeZone: 'America/New_York' });
    assert.deepEqual(extractCurrencies(events), ['USD', 'EUR', 'GBP', 'JPY']);
});

test('normalizeEvents respects explicit timeNote like Tentative from XML feed', () => {
    const events = normalizeEvents([
        {
            title: 'Treasury Currency Report',
            country: 'USD',
            date: '2026-12-09T00:00:00Z',
            impact: 'Low',
            timeNote: 'Tentative'
        }
    ], { timeZone: 'America/New_York' });
    assert.equal(events[0].timeLabel, 'Tentative');
});
