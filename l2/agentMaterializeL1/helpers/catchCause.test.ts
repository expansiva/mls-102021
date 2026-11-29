/// <mls fileReference="_102021_/l2/agentMaterializeL1/helpers/catchCause.test.ts" enhancement="_blank"/>

// d1_354 s2c: a catch that throws a new error records the cause on the server and shows the client only the safe message.

import assert from 'node:assert/strict';
import test from 'node:test';

import { catchCauseProblems } from '/_102021_/l2/agentMaterializeL1/helpers/m12Gates.js';

// The route of the telegram of 28/11: the catch had no binding and the cause was gone (SOURCE_GAP became UPSTREAM_ERROR with no reason).
const SHIPPED = `
  'telegram.bots.viewBotDeliveryStatus': async function (input, ctx) {
    const bot = await findBot(input.id, ctx);
    try {
      const status = await getDeliveryStatus({ accessKey: bot.details.accessKey }, ctx);
      return { deliveryStatus: { waitingMessageCount: status.waitingMessageCount } };
    } catch {
      throw new AppError('UPSTREAM_ERROR', \`Telegram delivery status for \${bot.name} could not be read.\`, 502, { id: bot.id });
    }
  },
`;

const GOOD = SHIPPED.replace('} catch {', '} catch (error) {').replace("      throw new AppError('UPSTREAM_ERROR'", "      ctx.log.error('telegram delivery status could not be read', { cause: error, botId: bot.id });\n      throw new AppError('UPSTREAM_ERROR'");

void test('a catch with no binding that throws a new error is refused: the cause is lost', () => {
  const problems = catchCauseProblems(SHIPPED);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /^CATCH_CAUSE_NOT_RECORDED \(line \d+\): .*ctx\.log\.error/u);
});

void test('a bound cause that is not logged is refused too', () => {
  const unlogged = SHIPPED.replace('} catch {', '} catch (error) {');
  assert.match(catchCauseProblems(unlogged).join('|'), /CATCH_CAUSE_NOT_RECORDED/u);
  const logged = unlogged.replace("      throw new AppError('UPSTREAM_ERROR'", "      ctx.log.error('another thing', { botId: bot.id });\n      throw new AppError('UPSTREAM_ERROR'");
  assert.match(catchCauseProblems(logged).join('|'), /CATCH_CAUSE_NOT_RECORDED/u, 'a log that does not carry the cause is not recording it');
});

void test('the cause logged on the server and a safe message to the client passes', () => {
  assert.deepEqual(catchCauseProblems(GOOD), []);
});

void test('the cause in the message or the details of the AppError is shown to the client: refused', () => {
  const shown = GOOD.replace('could not be read.`, 502', 'could not be read: ${error}`, 502');
  assert.match(catchCauseProblems(shown).join('|'), /CATCH_CAUSE_SHOWN/u);
  const details = GOOD.replace('{ id: bot.id }', '{ id: bot.id, cause: error }');
  assert.match(catchCauseProblems(details).join('|'), /CATCH_CAUSE_SHOWN/u);
});

void test('a catch that rethrows what it caught, one that throws nothing, and a comment are not looked at', () => {
  assert.deepEqual(catchCauseProblems("try { await run(); } catch (error) { throw error; }"), []);
  assert.deepEqual(catchCauseProblems("try { await run(); } catch (error) { ctx.log.error('x', { cause: error }); }"), []);
  assert.deepEqual(catchCauseProblems("// } catch { throw new AppError('X', 'y', 500); }"), []);
  assert.deepEqual(catchCauseProblems("try { await run(); } catch (error) { if (error instanceof AppError) throw error; ctx.log.error('x', { cause: error }); throw new AppError('X', 'safe', 500); }"), []);
});
