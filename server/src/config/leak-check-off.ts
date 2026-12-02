/**
 * Turns the password leak lookup off (ADR-096, R5) for a script that boots
 * the application and may set a password: the demo and volume seeds, and
 * any command in src/cli/ that boots it. Each imports this file as its
 * first statement, so a seed never calls out, whatever ../.env says.
 *
 * First, because AppModule reads its settings once, as it is imported, and
 * takes process.env ahead of ../.env. leak-check-off.spec.ts lists the
 * scripts and checks that each does; main.ts never imports it.
 */
process.env.PASSWORD_LEAK_CHECK = 'off';

export {};
