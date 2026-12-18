"""Source checks, not MQL compilation or terminal execution."""
from pathlib import Path
controller=Path('replay-backtest/ReplayController_SNR.mq5').read_text()
telemetry=Path('replay-backtest/replay_discovery.mqh').read_text()
assert '#include "replay_discovery.mqh"' in controller
assert 'ReplayDiscoveryInit();' in controller and 'ReplayDiscoveryPublish();' in controller
assert 'ReplayDiscoveryShutdown();' in controller
assert 'r[0].time!=cursor' in telemetry and 'FILE_COMMON' in telemetry
for forbidden in ('OrderSend(', 'OrderSendAsync(', 'CTrade', 'PositionClose('):
    assert forbidden not in controller and forbidden not in telemetry
print('PASS: controller discovery wiring and no trade operations (source checks only)')
