import { LightningElement, wire, api, track } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import { refreshApex } from '@salesforce/apex';
import getAppsWViolations from '@salesforce/apex/appProduct.getAppsWViolations';
import getAreas from '@salesforce/apex/appProduct.getAreas';
import getProds from '@salesforce/apex/appProduct.dataTableBuildFilter';
import cloneSingleApp from '@salesforce/apex/cpqProgramClone.cloneSingleApp';
import { deleteRecord } from 'lightning/uiRecordApi';
import LightningConfirm from 'lightning/confirm';
import { onLoadTotalPrice } from 'c/programBuilderHelper';

export default class AppDataTableCVMobile extends LightningElement{
     @api recordId;

    area = 'All';
    prodFilterValue = 'All';

    @track appList = [];

    areaId;
    copyAreaId;
    rowId;

    loaded = false;
    showOrder = false;
    showCopyDate = false;

    programName;
    customerName;
    totalPrice = 0.0;
    productList = [];
    allProds = [];
    error;

    lat;
    long;

    wiredAppsResult;
    delay;

    get hasApps() {
        return Array.isArray(this.appList) && this.appList.length > 0;
    }

    @wire(getAppsWViolations, { recordId: '$recordId' })
    wiredList(result) {
        this.wiredAppsResult = result;

        if (result.data) {
            this.appList = result.data.map((item) => {
                const convertedClass = item.app.Converted__c ? 'convertedCard' : '';
                const floorViolationClass = item.hasFloorViolation ? 'violationCard' : '';
                const cardClass = ['mobileListItem', convertedClass, floorViolationClass]
                    .filter(Boolean)
                    .join(' ');

                return {
                    ...item.app,
                    cardClass,
                    hasFloorViolation: item.hasFloorViolation
                };
            });

            this.programName = result.data[0] ? result.data[0].app.Program_Name__c : '';
            this.customerName = result.data[0] ? result.data[0].app.Customer_Name__c : '';
            this.totalPrice = onLoadTotalPrice(this.appList);
            this.error = undefined;
            this.loaded = true;
        } else if (result.error) {
            this.error = result.error;
            this.appList = [];
            this.loaded = true;
            // eslint-disable-next-line no-console
            console.log(this.error);
        }
    }

    @wire(getProds, { program: '$recordId' })
    wiredProds(result) {
        if (result.data) {
            this.buildProdFilter(result.data);
        } else if (result.error) {
            // eslint-disable-next-line no-console
            console.error('prod load => ' + result.error.body.message);
        }
    }

    @wire(getAreas, { recordId: '$recordId' })
    areaList;

    get areaOptions() {
        let ops = [{ label: 'All', value: 'All' }];

        if (this.areaList.data !== undefined) {
            const mapped = this.areaList.data.map((el) => {
                return { ...el };
            });
            ops = [{ label: 'All', value: 'All' }, ...mapped];
        }

        return ops;
    }

    buildProdFilter(data) {
        const initArray = [];
        this.allProds = [];

        for (let i = 0; i < data.length; i++) {
            const name = data[i].Product_Name__c;
            const id = data[i].Id;
            const appId = data[i].Application__r.Id;
            const obj = { label: name, value: id, app: appId };

            if (initArray.findIndex((x) => x.label === obj.label) === -1) {
                initArray.push(obj);
            }

            this.allProds.push(obj);
        }

        this.productList = [{ label: 'All', value: 'All' }, ...initArray];
        this.prodFilterValue = 'All';
    }

    filterProd(event) {
        const prodFilter = event.target.options.find((opt) => opt.value === event.detail.value);
        this.prodFilterValue = prodFilter.value;

        this.applyFilters();
    }

    selectArea(eventOrOption, fromCode = false) {
        if (fromCode) {
            this.areaId = eventOrOption.value;
            this.area = eventOrOption.value;
        } else {
            this.areaId = eventOrOption.detail.value;
            this.area = eventOrOption.detail.value;
        }

        this.applyFilters();
    }

    applyFilters() {
        let filtered = [...(this.wiredAppsResult?.data || [])].map((item) => {
            const convertedClass = item.app.Converted__c ? 'convertedCard' : '';
            const floorViolationClass = item.hasFloorViolation ? 'violationCard' : '';
            const cardClass = ['mobileListItem', convertedClass, floorViolationClass]
                .filter(Boolean)
                .join(' ');

            return {
                ...item.app,
                cardClass,
                hasFloorViolation: item.hasFloorViolation
            };
        });

        if (this.areaId && this.areaId !== 'All') {
            const areaOption = this.areaOptions.find((opt) => opt.value === this.areaId);
            if (areaOption) {
                filtered = filtered.filter((x) => x.Area_Name__c === areaOption.label);
            }
        }

        if (this.prodFilterValue && this.prodFilterValue !== 'All') {
            const prodFilter = this.productList.find((opt) => opt.value === this.prodFilterValue);
            const getApps = this.allProds.filter((x) => x.label.includes(prodFilter.label));

            filtered = filtered.filter((obj1) => {
                return getApps.some((obj2) => obj1.Id === obj2.app);
            });
        }

        this.appList = filtered;
        this.totalPrice = onLoadTotalPrice(this.appList);
    }

    async handleConfirm() {
        const res = await LightningConfirm.open({
            message: 'Do you want to delete this entry?',
            variant: 'headless',
            label: 'Delete'
        });
        return res;
    }

    handleDetailsClick(event) {
        const rowId = event.target.dataset.id;
        const areaId = event.target.dataset.area;

        this.dispatchEvent(
            new CustomEvent('details', {
                detail: {
                    appId: rowId,
                    areaId: areaId
                }
            })
        );
    }

    handleCopyClick(event) {
        this.rowId = event.target.dataset.id;
        this.copyAreaId = event.target.dataset.area;
        this.showCopyDate = true;
    }

    handleDeleteClick(event) {
        this.rowId = event.target.dataset.id;
        this.copyAreaId = event.target.dataset.area;
        this.handleDelete(this.rowId);
    }

    closeDatePicker() {
        this.showCopyDate = false;
    }

    async copyProgram(event) {
        const dateUpdate = event.detail.date;
        const areaId = event.detail.area;
        this.showCopyDate = false;
        this.loaded = false;

        try {
            const mess = await cloneSingleApp({
                appId: this.rowId,
                copyDate: dateUpdate,
                aId: areaId
            });

            if (mess === 'success') {
                this.dispatchEvent(
                    new ShowToastEvent({
                        title: 'Success',
                        message: 'Application copied successfully.',
                        variant: 'success'
                    })
                );
                await refreshApex(this.wiredAppsResult);
            } else {
                this.dispatchEvent(
                    new ShowToastEvent({
                        title: 'Error copying record',
                        message: JSON.stringify(mess),
                        variant: 'error'
                    })
                );
            }
        } finally {
            this.loaded = true;
        }
    }

    handleDelete(rowId) {
        this.handleConfirm().then((res) => {
            if (res === true) {
                this.loaded = false;

                deleteRecord(rowId)
                    .then(() => {
                        this.dispatchEvent(
                            new ShowToastEvent({
                                title: 'Success',
                                message: 'Application deleted.',
                                variant: 'success'
                            })
                        );
                        return refreshApex(this.wiredAppsResult);
                    })
                    .then(() => {
                        this.loaded = true;
                    })
                    .catch((error) => {
                        this.loaded = true;
                        this.dispatchEvent(
                            new ShowToastEvent({
                                title: 'Error deleting record',
                                message: JSON.stringify(error),
                                variant: 'error'
                            })
                        );
                    });
            }
        });
    }

    makeOrder() {
        this.showOrder = true;
    }

    closeOrder() {
        this.showOrder = false;
        refreshApex(this.wiredAppsResult);
    }

    @api
    refreshList() {
        if (this.wiredAppsResult) {
            refreshApex(this.wiredAppsResult);
        }
    }
}