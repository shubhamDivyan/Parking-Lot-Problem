"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RATES = exports.EvenDistributionStrategy = exports.NearestStrategy = exports.Vehicle = exports.ParkingLot = void 0;
const RATES = {
    CAR: 20,
    BIKE: 10,
    TRUCK: 30,
    EV_CAR: 25,
};
exports.RATES = RATES;
function formatTime(ms) {
    return new Date(ms).toISOString();
}
function hoursCeil(msDiff) {
    const hours = msDiff / (1000 * 60 * 60);
    return Math.ceil(hours);
}
class Vehicle {
    constructor(number, type) {
        this.number = number;
        this.type = type;
    }
}
exports.Vehicle = Vehicle;
class Slot {
    constructor(id, reservedForEV = false) {
        this.id = id;
        this.reservedForEV = reservedForEV;
        this.vehicle = null;
    }
    isFree() {
        return this.vehicle === null;
    }
    canAccept(vehicle) {
        if (!this.isFree())
            return false;
        if (this.reservedForEV && vehicle.type !== 'EV_CAR')
            return false;
        return true;
    }
}
class Floor {
    constructor(floorNumber, numberOfSlots) {
        this.floorNumber = floorNumber;
        this.slots = [];
        for (let i = 0; i < numberOfSlots; i++) {
            this.slots.push(new Slot(i + 1));
        }
        if (this.slots.length > 0)
            this.slots[0].reservedForEV = true;
    }
    freeSlotsCount() {
        return this.slots.filter((s) => s.isFree()).length;
    }
    findSlotForVehicle(vehicle) {
        if (vehicle.type === 'EV_CAR') {
            const evSlot = this.slots.find((s) => s.reservedForEV && s.isFree());
            if (evSlot)
                return evSlot;
        }
        return this.slots.find((s) => s.canAccept(vehicle));
    }
}
class Ticket {
    constructor(ticketId, vehicle, floorNumber, slotId) {
        this.ticketId = ticketId;
        this.vehicle = vehicle;
        this.floorNumber = floorNumber;
        this.slotId = slotId;
        this.entryTime = Date.now();
        this.exitTime = null;
        this.charges = null;
    }
    close(exitTime, charge) {
        this.exitTime = exitTime;
        this.charges = charge;
    }
}
class NearestStrategy {
    getSlot(parkingLot, vehicle) {
        for (const floor of parkingLot.floors) {
            const slot = floor.findSlotForVehicle(vehicle);
            if (slot)
                return { floor, slot };
        }
        return null;
    }
}
exports.NearestStrategy = NearestStrategy;
class EvenDistributionStrategy {
    getSlot(parkingLot, vehicle) {
        const candidateFloors = parkingLot.floors.filter((floor) => floor.slots.some((s) => s.canAccept(vehicle)));
        if (candidateFloors.length === 0)
            return null;
        candidateFloors.sort((a, b) => a.freeSlotsCount() - b.freeSlotsCount());
        const chosenFloor = candidateFloors[candidateFloors.length - 1] || candidateFloors[0];
        const slot = chosenFloor.findSlotForVehicle(vehicle);
        if (slot)
            return { floor: chosenFloor, slot };
        for (const floor of candidateFloors) {
            const s = floor.findSlotForVehicle(vehicle);
            if (s)
                return { floor, slot: s };
        }
        return null;
    }
}
exports.EvenDistributionStrategy = EvenDistributionStrategy;
class ParkingLot {
    constructor(name, numberOfFloors, slotsPerFloor, strategy = new NearestStrategy()) {
        this.name = name;
        this.floors = [];
        for (let i = 0; i < numberOfFloors; i++) {
            this.floors.push(new Floor(i + 1, slotsPerFloor));
        }
        this.strategy = strategy;
        this.tickets = new Map();
        this.vehicleTicketMap = new Map();
        this.nextTicketId = 1;
    }
    setStrategy(strategy) {
        this.strategy = strategy;
    }
    parkVehicle(vehicle) {
        if (this.vehicleTicketMap.has(vehicle.number)) {
            return { success: false, message: 'Vehicle already parked' };
        }
        const res = this.strategy.getSlot(this, vehicle);
        if (!res)
            return { success: false, message: 'Parking Full or no suitable slot' };
        const { floor, slot } = res;
        slot.vehicle = vehicle;
        const ticketId = `T-${this.nextTicketId++}`;
        const ticket = new Ticket(ticketId, vehicle, floor.floorNumber, slot.id);
        this.tickets.set(ticketId, ticket);
        this.vehicleTicketMap.set(vehicle.number, ticketId);
        return { success: true, ticket };
    }
    unpark(ticketId) {
        const ticket = this.tickets.get(ticketId);
        if (!ticket)
            return { success: false, message: 'Invalid ticket' };
        const { floorNumber, slotId, vehicle } = ticket;
        const floor = this.floors[floorNumber - 1];
        const slot = floor.slots.find((s) => s.id === slotId);
        if (!slot || slot.vehicle === null)
            return { success: false, message: 'Slot already free' };
        const exitTime = Date.now();
        const durationMs = exitTime - ticket.entryTime;
        const hours = hoursCeil(durationMs);
        const rate = RATES[vehicle.type] || 0;
        const charge = hours * rate;
        slot.vehicle = null;
        ticket.close(exitTime, charge);
        this.vehicleTicketMap.delete(vehicle.number);
        return {
            success: true,
            receipt: {
                ticketId: ticket.ticketId,
                vehicleNumber: ticket.vehicle.number,
                vehicleType: ticket.vehicle.type,
                floorNumber: ticket.floorNumber,
                slotId: ticket.slotId,
                entryTime: formatTime(ticket.entryTime),
                exitTime: formatTime(ticket.exitTime),
                hoursCharged: hours,
                ratePerHour: rate,
                total: ticket.charges,
            },
        };
    }
    status() {
        return this.floors.map((f) => ({
            floorNumber: f.floorNumber,
            slots: f.slots.map((s) => ({
                id: s.id,
                reservedForEV: s.reservedForEV,
                occupied: !s.isFree(),
                vehicle: s.vehicle ? s.vehicle.number : null,
            })),
        }));
    }
}
exports.ParkingLot = ParkingLot;
if (require.main === module) {
    const lot = new ParkingLot('Mall Lot', 2, 4, new EvenDistributionStrategy());
    const v1 = new Vehicle('KA-01-AA-1111', 'CAR');
    const v2 = new Vehicle('KA-01-BB-2222', 'EV_CAR');
    console.log(lot.parkVehicle(v1));
    console.log(lot.parkVehicle(v2));
    console.log(JSON.stringify(lot.status(), null, 2));
    for (const t of lot.tickets.values()) {
        t.entryTime -= 2 * 60 * 60 * 1000;
    }
    const tId = lot.vehicleTicketMap.get(v1.number);
    console.log(lot.unpark(tId));
}
