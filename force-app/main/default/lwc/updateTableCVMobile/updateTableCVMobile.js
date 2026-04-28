import { LightningElement, wire, api } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import { getRecord } from 'lightning/uiRecordApi';
import cloneSingleApp from '@salesforce/apex/cpqProgramClone.cloneSingleApp';
import getAreas from '@salesforce/apex/appProduct.getAreas';

import AREA from '@salesforce/schema/Application__c.Area__c';
import SQFT from '@salesforce/schema/Application__c.Area__r.Area_Sq_Feet__c';
import PREFMEASURE from '@salesforce/schema/Application__c.Area__r.Pref_U_of_M__c';

const fields = [AREA, SQFT, PREFMEASURE];

export default class UpdateTableCVMobile extends LightningElement {
    @api recordId;
    @api appId;
    @api areaId;

    loaded = false;
    showCopyDate = false;
    showButton = true;
    buttonText = 'Save Changes';
    disableBtn = false;
    ornamental = false;
    sqFt;
    areaOptions = [];

    connectedCallback() {
        this.loaded = true;
    }

    @wire(getAreas, { recordId: '$recordId' })
    wiredAreas({ error, data }) {
        if (data) {
            this.areaOptions = data;
        } else if (error) {
            this.areaOptions = [];
        }
    }

    @wire(getRecord, { recordId: '$appId', fields })
    wiredAreaInfo({ error, data }) {
        if (error) {
            let message = 'Unknown error';
            if (Array.isArray(error.body)) {
                message = error.body.map((e) => e.message).join(', ');
            } else if (error.body && typeof error.body.message === 'string') {
                message = error.body.message;
            }

            this.dispatchEvent(
                new ShowToastEvent({
                    title: 'Unable to Load Application',
                    message,
                    variant: 'error'
                })
            );
        } else if (data) {
            this.sqFt = data.fields.Area__r.value.fields.Area_Sq_Feet__c.value;
            this.areaId = data.fields.Area__c.value;
            const prefMeasure = data.fields.Area__r.value.fields.Pref_U_of_M__c.value;
            this.ornamental = prefMeasure === '100 Gal';
        }
    }

    addProducts() {
        this.buttonText = 'Done';
        this.showButton = false;

        if (!this.ornamental) {
            const child = this.template.querySelector('c-update-rate-price-c-v-mobile');
            if (child && typeof child.addProducts === 'function') {
                child.addProducts();
            }
        } else {
            const child = this.template.querySelector('c-update-ornamental-rate-price');
            if (child && typeof child.addProducts === 'function') {
                child.addProducts();
            }
        }
    }

    copyApp() {
        this.showCopyDate = true;
    }

    closeDatePicker() {
        this.showCopyDate = false;
    }

    async copyProgram(event) {
        this.loaded = false;
        const dateUpdate = event.detail.date;
        const selectedAreaId = event.detail.area;
        this.showCopyDate = false;

        try {
            const result = await cloneSingleApp({
                appId: this.appId,
                copyDate: dateUpdate,
                aId: selectedAreaId
            });

            if (result === 'success') {
                this.dispatchEvent(
                    new ShowToastEvent({
                        title: 'Copy Complete',
                        message: 'Application copied successfully.',
                        variant: 'success'
                    })
                );

                this.dispatchEvent(new CustomEvent('saved'));
                this.handleClose();
            } else {
                this.dispatchEvent(
                    new ShowToastEvent({
                        title: 'Unable to Copy Application',
                        message: typeof result === 'string' ? result : 'Please try again.',
                        variant: 'error'
                    })
                );
            }
        } catch (error) {
            this.dispatchEvent(
                new ShowToastEvent({
                    title: 'Unable to Copy Application',
                    message: 'Something went wrong while copying this application.',
                    variant: 'error'
                })
            );
        } finally {
            this.loaded = true;
        }
    }

    handleNext() {
        const txt = this.buttonText;

        if (!this.ornamental) {
            const child = this.template.querySelector('c-update-rate-price-c-v-mobile');

            switch (txt) {
                case 'Save Changes':
                    this.showButton = true;
                    if (child && typeof child.evalUpdate === 'function') {
                        child.evalUpdate();
                    }
                    break;
                case 'Done':
                    this.showButton = true;
                    this.buttonText = 'Save Changes';
                    if (child && typeof child.closeAdd === 'function') {
                        child.closeAdd();
                    }
                    break;
                default:
                    break;
            }
        } else {
            const child = this.template.querySelector('c-update-ornamental-rate-price');

            switch (txt) {
                case 'Save Changes':
                    this.showButton = true;
                    if (child && typeof child.update === 'function') {
                        child.update();
                    }
                    break;
                case 'Done':
                    this.showButton = true;
                    this.buttonText = 'Save Changes';
                    if (child && typeof child.closeAdd === 'function') {
                        child.closeAdd();
                    }
                    break;
                default:
                    break;
            }
        }
    }

    handleClose() {
        this.showButton = true;
        this.buttonText = 'Save Changes';
        this.disableBtn = false;
        this.showCopyDate = false;

        this.dispatchEvent(new CustomEvent('close'));
    }

    handleSaved() {
        this.dispatchEvent(new CustomEvent('saved'));
    }

    badPrice(event) {
        this.disableBtn = event.detail;
    }
}