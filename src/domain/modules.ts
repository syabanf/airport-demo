import type { Handlers, Permissions } from './tx'
import { airsideHandlers, airsidePermissions, seedAirside, type AirsideCommand, type AirsideState } from './airside'
import { avsecHandlers, avsecPermissions, seedAvsec, type AvsecCommand, type AvsecState } from './avsec'
import { careHandlers, carePermissions, seedCare, type CareCommand, type CareState } from './care'
import { cmmsHandlers, cmmsPermissions, seedCmms, type CmmsCommand, type CmmsState } from './cmms'
import { commerceHandlers, commercePermissions, seedCommerce, type CommerceCommand, type CommerceState } from './commerce'
import { controlHandlers, controlPermissions, seedControl, type ControlCommand, type ControlState } from './control'
import { devicesHandlers, devicesPermissions, seedDevices, type DevicesCommand, type DevicesState } from './devices'
import { landsideHandlers, landsidePermissions, seedLandside, type LandsideCommand, type LandsideState } from './landside'
import { loungeHandlers, loungePermissions, type LoungeCommand, type LoungeState } from './lounge'
import { paymentsHandlers, paymentsPermissions, seedPayments, type PaymentsCommand, type PaymentsState } from './payments'
import { seedLounge } from './seedLounge'
import { trackingHandlers, trackingPermissions, type TrackingCommand } from './tracking'
import { workforceHandlers, workforcePermissions, seedWorkforce, type WorkforceCommand, type WorkforceState } from './workforce'

/** Each module owns its slice of the state, its commands and their rules in one file. This file joins them. */
export interface ModuleState extends LoungeState, PaymentsState, DevicesState, CmmsState, AirsideState, AvsecState, ControlState, CareState, WorkforceState, LandsideState, CommerceState {}
export type ModuleCommand = LoungeCommand | PaymentsCommand | DevicesCommand | CmmsCommand | AirsideCommand | AvsecCommand | ControlCommand | CareCommand | WorkforceCommand | LandsideCommand | CommerceCommand | TrackingCommand
export const modulePermissions: Permissions<ModuleCommand> = { ...loungePermissions, ...paymentsPermissions, ...devicesPermissions, ...cmmsPermissions, ...airsidePermissions, ...avsecPermissions, ...controlPermissions, ...carePermissions, ...workforcePermissions, ...landsidePermissions, ...commercePermissions, ...trackingPermissions }
export const moduleHandlers: Handlers<ModuleCommand> = { ...loungeHandlers, ...paymentsHandlers, ...devicesHandlers, ...cmmsHandlers, ...airsideHandlers, ...avsecHandlers, ...controlHandlers, ...careHandlers, ...workforceHandlers, ...landsideHandlers, ...commerceHandlers, ...trackingHandlers }
export const seedModules = (): ModuleState => ({ ...seedLounge(), ...seedPayments(), ...seedDevices(), ...seedCmms(), ...seedAirside(), ...seedAvsec(), ...seedControl(), ...seedCare(), ...seedWorkforce(), ...seedLandside(), ...seedCommerce() })
