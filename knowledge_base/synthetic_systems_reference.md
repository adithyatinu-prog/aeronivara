# SYNTHETIC RESEARCH REFERENCE: ELECTRICAL, HYDRAULIC, NAV & COMM SYSTEMS
<!-- PAGE 1 -->
## Notice
This document is a **synthetic research reference** for AeroNivara academic simulation demonstrations. It is not an approved aircraft checklist.

## Section 2.1: Main Electrical Bus Undervoltage
When main bus voltage drops below 25.5 V or main bus status indicates OFFLINE:
- Verify backup battery bus engagement (`ACTIVE_ON_BATT`).
- Expect potential load-shedding of non-essential avionics, including GPS and navigation receivers.
- VHF/ATC communication transceivers may become degraded if bus voltage continues to fall.

<!-- PAGE 2 -->
## Section 2.2: Hydraulic System Low Pressure
When simulated hydraulic pressure falls below 2400 psi (nominal 3000 psi):
- Monitor pressure decay rate and verify whether engine RPM degradation is a contributing factor.
- Expect increased control effort in simulated flight-control actuators.

## Section 2.3: Communication & Navigation Sensor Loss
- If VHF/ATC communication becomes unavailable, record the last known simulated ATC acknowledgement time.
- If GPS/navigation sensors become unavailable, cross-check magnetic heading and pitot/ADC airspeed instruments.
- If primary and backup airspeed indicators disagree by more than 15 knots, treat airspeed as unconfirmed until cross-checked.
