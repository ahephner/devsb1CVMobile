import { LightningElement, api, track, wire } from 'lwc';
import appProducts from '@salesforce/apex/appProduct.appProducts';
import getPricing from '@salesforce/apex/appProduct.pricing';
import updateApplication from '@salesforce/apex/addApp.updateApplication';
import updateProducts from '@salesforce/apex/addApp.updateProducts';
import multiUpdateProd from '@salesforce/apex/addApp.multiUpdateProd';
import { getObjectInfo, getPicklistValues } from 'lightning/uiObjectInfoApi';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';

import PRODUCT_OBJ from '@salesforce/schema/App_Product__c';
import NOTE from '@salesforce/schema/App_Product__c.Note__c';

import {
    appTotal,
    alreadyAdded,
    pref,
    calcDryFert,
    calcLiqFert,
    unitsRequired,
    roundNum,
    pricePerUnit,
    merge,
    areaTreated,
    sumFert,
    totalUsed,
    lowVolume,
    lvUnits
} from 'c/programBuilderHelper';

export default class UpdateRatePriceCVMobile extends LightningElement{
     @api appId;

    @track prodlist = [];
    @track productIds = [];

    loaded = false;
    addMore = false;
    updateMulti = false;

    appName;
    appDate;
    updateAppId;
    areaId;
    areaName;
    accountId;
    areaSizeM = 0;
    areaAcres = 0;
    areaUM = '';
    programId;
    parentApp;
    multiApp = false;

    appTotalPrice = 0;
    appTotalN = 0;
    appTotalP = 0;
    appTotalK = 0;
    totalCostPerM = 0;

    oppNote = '';
    wasNewNote = false;

    dropShipCheck = false;
    isDropShip = false;
    tankSize;
    sprayMeasure;
    spraySize;

    radioSelection;

    @wire(getObjectInfo, { objectApiName: PRODUCT_OBJ })
    objectInfo;

    @wire(getPicklistValues, {
        recordTypeId: '$objectInfo.data.defaultRecordTypeId',
        fieldApiName: NOTE
    })
    noteOps;

    connectedCallback() {
        this.loadProducts();
    }

    get hasProducts() {
        return Array.isArray(this.prodlist) && this.prodlist.length > 0;
    }

    get hasFertility() {
        return this.appTotalN > 0 || this.appTotalP > 0 || this.appTotalK > 0;
    }

    get noteOptions() {
        return this.noteOps?.data?.values || [];
    }

    get measOptions() {
        return [
            { label: 'M', value: 'M' },
            { label: 'Acre', value: 'Acre' }
        ];
    }

    get unitArea() {
        return [
            { label: 'OZ/M', value: 'OZ/M' },
            { label: 'OZ/Acre', value: 'OZ/Acre' },
            { label: 'LB/M', value: 'LB/M' },
            { label: 'LB/Acre', value: 'LB/Acre' },
            { label: '100 Gal', value: '100 Gal' }
        ];
    }

    get radioOpts() {
        return [
            { label: 'This application only', value: 'one' },
            { label: 'This and future scheduled applications', value: 'series' }
        ];
    }

    async loadProducts() {
        try {
            this.loaded = false;
            this.appTotalPrice = 0;
            this.appTotalN = 0;
            this.appTotalP = 0;
            this.appTotalK = 0;

            const prodIds = new Set();
            const firstLoad = await appProducts({ app: this.appId });

            const nonPrice = firstLoad.map((item, index) => {
                prodIds.add(item.Product__c);

                this.appTotalPrice += item.Total_Price__c || 0;
                this.appTotalN += item.N__c || 0;
                this.appTotalP += item.P__c || 0;
                this.appTotalK += item.K__c || 0;

                return {
                    ...item,
                    keyId: item.Id || `${item.Product__c}-${index}`,
                    Product2Id: item.Product__c,
                    Product_Name__c: item.Product__r?.Name || item.Product_Name__c,
                    Product_SDS_Label__c: item.Product__r?.Website_Label__c,
                    allowEdit: item.Product__r?.Agency_Pricing__c ? true : false,
                    goodPrice: true,
                    showNote: false,
                    btnLabel: 'Add Note',
                    btnValue: 'Note',
                    manCharge: item.Product_Code__c?.toLowerCase().includes('manual charge'),
                    agencyProd: item.Product__r?.Agency_Pricing__c,
                    isFert: item.Product__r?.hasFertilizer__c,
                    Product_Type__c: item.Product__r?.Product_Type__c,
                    galLb: item.Product__r?.X1_Gallon_Weight__c,
                    nVal: item.Product__r?.N__c,
                    pVal: item.Product__r?.P__c,
                    kVal: item.Product__r?.K__c,
                    Floor_Price__c: item.Product__r?.Floor_Price__c,
                    prevAppId: item.Application__r?.Prev_App_Id__c || item.Application__c,
                    unitAreaStyles: 'slds-col slds-size_2-of-12',
                    Spray_Vol_M__c: item.Spray_Vol_M__c || ''
                };
            });

            const pricing = await getPricing({ ids: [...prodIds] });
            this.prodlist = await merge(nonPrice, pricing);

            if (this.prodlist.length) {
                const first = this.prodlist[0];

                this.accountId = first.Application__r?.Area__r?.Program__r?.Account__c;
                this.appName = first.Application__r?.Name;
                this.appDate = first.Application__r?.Date__c;
                this.updateAppId = first.Application__c;
                this.programId = first.Application__r?.Program_ID__c;
                this.areaId = first.Application__r?.Area__c;
                this.areaName = first.Area__c;
                this.areaUM = first.Application__r?.Area__r?.Pref_U_of_M__c || '';
                this.oppNote = first.Application__r?.Note__c || '';
                this.multiApp = first.Application__r?.Multi_Application__c || false;
                this.parentApp = first.Application__r?.Parent_Application__c;
                this.dropShipCheck = !!first.Application__r?.Direct_Ship__c;
                this.isDropShip = !!first.Application__r?.Direct_Ship__c;
                this.tankSize = first.Application__r?.Tank_Size__c;
                this.sprayMeasure = first.Application__r?.Spray_Vol_Meas__c;
                this.spraySize = first.Application__r?.Spray_Vol__c;

                this.areaSizeM = roundNum(
                    parseFloat(first.Application__r?.Area__r?.Area_Sq_Feet__c || 0),
                    2
                );
                this.areaAcres = roundNum(
                    parseFloat(first.Application__r?.Area__r?.Area_Acres__c || 0),
                    2
                );
            }

            this.appTotalN = roundNum(this.appTotalN, 4);
            this.appTotalP = roundNum(this.appTotalP, 4);
            this.appTotalK = roundNum(this.appTotalK, 4);

            this.recalculateAll();
            this.loaded = true;
            this.emitPriceState();
        } catch (error) {
            this.showError('Unable to Load Application', error);
            this.loaded = true;
        }
    }

    @api
    addProducts() {
        this.addMore = true;
    }

    @api
    closeAdd() {
        this.addMore = false;
    }

    @api
    evalUpdate() {
        if (this.multiApp) {
            this.updateMulti = true;
        } else {
            this.update();
        }
    }

    findIndexByProductId(productId) {
        return this.prodlist.findIndex((prod) => prod.Product2Id === productId);
    }

    findIndexByCode(code) {
        return this.prodlist.findIndex((prod) => prod.Product_Code__c === code);
    }

    trackProduct(productId) {
        if (productId && !this.productIds.includes(productId)) {
            this.productIds.push(productId);
        }
    }

    recalculateProduct(index) {
        const item = this.prodlist[index];
        if (!item) return;

        const rate = Number(item.Rate2__c) || 0;
        const price = Number(item.Unit_Price__c) || 0;
        const size = Number(item.Product_Size__c) || 0;
        const sprayPerM = Number(item.Spray_Vol_M__c) || 0;

        if (!item.Unit_Area__c || rate <= 0 || size <= 0) {
            item.Units_Required__c = item.Units_Required__c || 1;
            item.Total_Price__c = roundNum((Number(item.Units_Required__c) || 0) * price, 2);
            return;
        }

        if (item.Unit_Area__c !== '100 Gal') {
            item.isLowVol__c = false;
            item.Units_Required__c = unitsRequired(item.Unit_Area__c, rate, this.areaSizeM, size);
            item.totalUsed = totalUsed(item.Unit_Area__c, this.areaSizeM, rate);
            item.Total_Price__c = roundNum(item.Units_Required__c * price, 2);

            const prodCost = pricePerUnit(price, size, rate, item.Unit_Area__c);
            item.Cost_per_M__c = prodCost.perThousand;
            item.Cost_per_Acre__c = prodCost.perAcre;
            item.Acres_Treated__c = areaTreated(size, rate, item.Unit_Area__c);

            if (item.isFert) {
                const fert = item.Product_Type__c === 'Dry'
                    ? calcDryFert(rate, item)
                    : calcLiqFert(rate, item);

                item.N__c = fert.n;
                item.P__c = fert.p;
                item.K__c = fert.k;
            } else {
                item.N__c = 0;
                item.P__c = 0;
                item.K__c = 0;
            }
        } else {
            item.isLowVol__c = true;

            if (sprayPerM > 0) {
                const finished = lowVolume(rate, size, sprayPerM, price);
                item.Units_Required__c = lvUnits(this.areaSizeM, sprayPerM, size, rate);
                item.Total_Price__c = roundNum(item.Units_Required__c * price, 2);
                item.Cost_per_M__c = finished.singleThousand;
                item.Cost_per_Acre__c = finished.singleAcre;
                item.Acres_Treated__c = finished.acresTreated;
            }
        }
    }

    recalculateAll() {
        this.prodlist.forEach((_, index) => this.recalculateProduct(index));
        this.appTotalPrice = appTotal(this.prodlist);

        const totalCostM = this.prodlist.reduce((t, item) => t + (Number(item.Cost_per_M__c) || 0), 0);
        this.totalCostPerM = roundNum(totalCostM, 2);

        const fertTotals = sumFert(this.prodlist);
        this.appTotalN = roundNum(fertTotals.N__c || 0, 4);
        this.appTotalP = roundNum(fertTotals.P__c || 0, 4);
        this.appTotalK = roundNum(fertTotals.K__c || 0, 4);

        this.prodlist = [...this.prodlist];
    }

    emitPriceState() {
        let hasViolation = false;

        if (!this.isDropShip) {
            hasViolation = this.prodlist.some((item) => {
                const floor = Number(item.Product__r?.Floor_Price__c || item.Floor_Price__c || 0);
                const unitPrice = Number(item.Unit_Price__c || 0);
                return unitPrice < floor;
            });
        }

        this.dispatchEvent(
            new CustomEvent('price', {
                detail: hasViolation
            })
        );
    }

    newRate(event) {
        const index = this.findIndexByCode(event.target.name);
        if (index < 0) return;

        this.prodlist[index].Rate2__c = Number(event.detail.value) || 0;
        this.trackProduct(this.prodlist[index].Product__c);
        this.recalculateAll();
        this.emitPriceState();
    }

    handleUnitArea(event) {
        const index = this.findIndexByProductId(event.target.name);
        if (index < 0) return;

        this.prodlist[index].Unit_Area__c = event.detail.value;
        this.trackProduct(this.prodlist[index].Product__c);
        this.recalculateAll();
        this.emitPriceState();
    }

    handleLowVol(event) {
        const index = this.findIndexByProductId(event.target.name);
        if (index < 0) return;

        this.prodlist[index].Spray_Vol_M__c = Number(event.detail.value) || 0;
        this.trackProduct(this.prodlist[index].Product__c);
        this.recalculateAll();
        this.emitPriceState();
    }

    newPrice(event) {
        const index = this.findIndexByProductId(event.target.name);
        if (index < 0) return;

        this.prodlist[index].Unit_Price__c = Number(event.detail.value) || 0;
        this.trackProduct(this.prodlist[index].Product__c);
        this.recalculateAll();
        this.emitPriceState();
    }

    prodNote(event) {
        const index = this.findIndexByProductId(event.target.name);
        if (index < 0) return;

        this.prodlist[index].Note__c = event.detail.value;
        this.trackProduct(this.prodlist[index].Product__c);
        this.prodlist = [...this.prodlist];
    }

    manName(event) {
        const index = this.findIndexByProductId(event.target.name);
        if (index < 0) return;

        this.prodlist[index].Note_Other__c = event.detail.value;
        this.prodlist = [...this.prodlist];
    }

    manSize(event) {
        const index = this.findIndexByProductId(event.target.name);
        if (index < 0) return;

        const size = Number(event.detail.value) || 0;
        this.prodlist[index].Manual_Charge_Size__c = size;
        this.prodlist[index].Product_Size__c = size;
        this.trackProduct(this.prodlist[index].Product__c);
        this.recalculateAll();
        this.emitPriceState();
    }

    handleOnselect(event) {
        const choice = event.detail.value;
        const code = event.target.name;
        const item = this.prodlist.find((x) => x.Product_Code__c === code);

        if (!item) return;

        switch (choice) {
            case 'Note':
                item.showNote = true;
                item.btnValue = 'Stash';
                item.btnLabel = 'Hide Note';
                break;
            case 'Delete':
                this.handleRemoveByCode(code);
                return;
            case 'Stash':
                item.showNote = false;
                item.btnValue = 'Note';
                item.btnLabel = 'Add Note';
                break;
            default:
                break;
        }

        this.prodlist = [...this.prodlist];
    }

    handleRemoveByCode(code) {
        this.prodlist = this.prodlist.filter((item) => item.Product_Code__c !== code);
        this.recalculateAll();
        this.emitPriceState();
    }

    listenNewProd(event) {
        const newProd = event.detail?.rowProduct ?? event.detail.Product__c;
        const alreadyThere = alreadyAdded(newProd, this.prodlist);

        if (!alreadyThere && event.detail.rowProduct !== undefined) {
            this.handleNewProd(event);
        } else if (!alreadyThere) {
            this.handleHistoric(event);
        }
    }

    handleNewProd(event) {
        const d = event.detail;

        this.prodlist = [
            ...this.prodlist,
            {
                keyId: `${d.rowProduct}-${Date.now()}`,
                Id: '',
                Product__c: d.rowProduct,
                Product2Id: d.rowProduct,
                Product_Name__c: d.rowName,
                Product_Code__c: d.rowCode,
                Rate2__c: 0,
                Application__c: this.updateAppId,
                Note__c: '',
                Units_Required__c: 1,
                Unit_Area__c: pref(this.areaUM, d.rowProdType),
                Unit_Price__c: d.rowAgency ? d.rowFlrPrice : d.rowUnitPrice,
                Product_Cost__c: d.rowAgency ? 0 : d.rowCost,
                Total_Price__c: d.rowAgency ? d.rowFlrPrice : d.rowUnitPrice,
                Cost_per_M__c: 0,
                Cost_per_Acre__c: 0,
                Product_Size__c: d.rowSize,
                allowEdit: d.rowAgency ? true : false,
                altPriceBookEntryId__c: d.alt_PBE_Id,
                altPriceBookId__c: d.alt_PB_Id,
                altPriceBookName__c: d.alt_PB_Name,
                Area__c: this.areaId,
                nVal: d.rowN,
                pVal: d.rowP,
                kVal: d.rowK,
                N__c: 0,
                P__c: 0,
                K__c: 0,
                isFert: d.isFert,
                galLb: d.galWeight,
                agencyProd: d.rowAgency,
                Floor_Price__c: d.rowFlrPrice,
                Level_1_UserView__c: d.rowLevelOne,
                showNote: false,
                btnLabel: 'Add Note',
                btnValue: 'Note',
                totalUsed: 0,
                Product_Type__c: d.rowProdType,
                Product_SDS_Label__c: d.rowWebSiteLabel,
                Note_Other__c: '',
                Manual_Charge_Size__c: 0,
                manCharge: d.rowName?.toLowerCase().includes('manual charge'),
                isLowVol__c: false,
                Spray_Vol_M__c: '',
                Product__r: {
                    Floor_Price__c: d.rowFlrPrice
                }
            }
        ];

        this.trackProduct(d.rowProduct);
        this.recalculateAll();
        this.emitPriceState();
    }

    handleHistoric(event) {
        const d = event.detail;

        this.prodlist = [
            ...this.prodlist,
            {
                keyId: `${d.Product__c}-${Date.now()}`,
                Id: '',
                Product__c: d.Product__c,
                Product2Id: d.Product__c,
                Product_Name__c: d.Name,
                Product_Code__c: d.ProductCode,
                Rate2__c: 0,
                Application__c: this.updateAppId,
                Note__c: '',
                Units_Required__c: 1,
                Unit_Area__c: pref(this.areaUM, d.Product_Type__c),
                Unit_Price__c: d.agency ? d.floorPrice : d.unitCost,
                Product_Cost__c: d.agency ? 0 : d.unitCost,
                Total_Price__c: d.agency ? d.floorPrice : d.UnitPrice,
                Cost_per_M__c: 0,
                Cost_per_Acre__c: 0,
                Product_Size__c: d.Product_Size__c,
                allowEdit: d.agency ? true : false,
                altPriceBookEntryId__c: d.alt_PBE_Id,
                altPriceBookId__c: d.alt_PB_Id,
                altPriceBookName__c: d.alt_PB_Name,
                Area__c: this.areaId,
                nVal: d.nVal,
                pVal: d.pVal,
                kVal: d.kVal,
                N__c: 0,
                P__c: 0,
                K__c: 0,
                isFert: d.isFert,
                galLb: d.galWeight,
                agencyProd: d.agency,
                Floor_Price__c: d.floorPrice,
                showNote: false,
                btnLabel: 'Add Note',
                btnValue: 'Note',
                totalUsed: 0,
                Product_Type__c: d.Product_Type__c,
                Product_SDS_Label__c: d.labelURL,
                Note_Other__c: '',
                Manual_Charge_Size__c: 0,
                manCharge: false,
                isLowVol__c: false,
                Spray_Vol_M__c: '',
                Product__r: {
                    Floor_Price__c: d.floorPrice
                }
            }
        ];

        this.trackProduct(d.Product__c);
        this.recalculateAll();
        this.emitPriceState();
    }

    newAppNote(event) {
        this.wasNewNote = true;
        this.oppNote = event.detail.value;
    }

    handleDropShip(event) {
        this.isDropShip = event.target.checked;
        this.emitPriceState();
    }

    setVolume(event) {
        this.spraySize = Number(event.detail.value) || 0;
    }

    setUoM(event) {
        this.sprayMeasure = event.detail.value;
    }

    setTankSize(event) {
        this.tankSize = Number(event.detail.value) || 0;
    }

    setBTN(event) {
        this.radioSelection = event.target.value;
    }

    cancelEval() {
        this.updateMulti = false;
    }

    evalUpdates() {
        if (!this.radioSelection) {
            return;
        }

        if (this.radioSelection !== 'one') {
            this.updateSeries();
        } else {
            this.updateMulti = false;
            this.update();
        }
    }

    async updateSeries() {
        try {
            this.loaded = false;

            const params = {
                appName: this.appName,
                appDate: this.appDate,
                appArea: this.areaId,
                appNote: this.oppNote,
                ds: this.isDropShip,
                tankSize: this.tankSize,
                measurement: this.sprayMeasure,
                volume: this.spraySize
            };

            await updateApplication({ wrapper: params, id: this.appId, newNote: this.wasNewNote });
            await updateProducts({ products: this.prodlist });
            await multiUpdateProd({
                prodIds: this.productIds,
                appDate: this.appDate,
                parentId: this.prodlist[0]?.prevAppId,
                currentRecId: this.prodlist[0]?.Application__c,
                parentAp: this.parentApp,
                updateType: this.radioSelection,
                area: this.areaId,
                program: this.programId
            });

            this.showSuccess('Changes Saved', 'Your application and future scheduled items were updated.');
            this.updateMulti = false;
            this.dispatchEvent(new CustomEvent('update'));
        } catch (error) {
            this.showError('Unable to Save Changes', error);
        } finally {
            this.loaded = true;
        }
    }

    @api
    update() {
        this.loaded = false;

        const params = {
            appName: this.appName,
            appDate: this.appDate,
            appArea: this.areaId,
            appNote: this.oppNote,
            ds: this.isDropShip,
            tankSize: this.tankSize,
            measurement: this.sprayMeasure,
            volume: this.spraySize
        };

        updateApplication({ wrapper: params, id: this.appId, newNote: this.wasNewNote })
            .then(() => {
                return updateProducts({ products: this.prodlist });
            })
            .then(() => {
                this.showSuccess('Changes Saved', 'Your application was updated successfully.');
                this.dispatchEvent(new CustomEvent('update'));
            })
            .catch((error) => {
                this.showError('Unable to Save Changes', error);
            })
            .finally(() => {
                this.loaded = true;
            });
    }

    showSuccess(title, message) {
        this.dispatchEvent(
            new ShowToastEvent({
                title,
                message,
                variant: 'success'
            })
        );
    }

    showError(title, error) {
        let message = 'Unknown error';

        if (Array.isArray(error?.body)) {
            message = error.body.map((e) => e.message).join(', ');
        } else if (typeof error?.body?.message === 'string') {
            message = error.body.message;
        } else if (typeof error?.message === 'string') {
            message = error.message;
        }

        this.dispatchEvent(
            new ShowToastEvent({
                title,
                message,
                variant: 'error'
            })
        );
    }
}